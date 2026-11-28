// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title MilestoneEscrow
 * @notice Permissionless two-party escrow for freelance milestones paid in USDC.
 * @dev On Arc Testnet, pass 0x3600000000000000000000000000000000000000
 * as the token address. Amounts are raw USDC units (1 USDC = 1_000_000).
 * Intended for standard, non-rebasing, non-fee-on-transfer USDC only.
 * There is no administrator, arbitration, fee, or native-currency payment path.
 */
contract MilestoneEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice The lifecycle of an individual milestone.
    enum Status { Created, Funded, Submitted, Released, Refunded, Cancelled }

    /// @notice Milestone terms and lifecycle timestamps (Unix seconds).
    /// @dev workPeriodDays is measured in days; timestamps remain zero until set.
    struct Milestone {
        address client;
        address freelancer;
        uint256 amount;
        string title;
        Status status;
        uint64 workPeriodDays;
        uint64 fundedAt;
        uint64 submittedAt;
    }

    /// @notice Time a client has to review a submission before unilateral release.
    uint256 public constant REVIEW_PERIOD = 7 days;

    /// @notice Additional time after the review period before client recovery is allowed.
    uint256 public constant CLAIM_GRACE = 30 days;

    /// @notice The immutable ERC-20 token used for every payment.
    IERC20 public immutable usdc;

    Milestone[] private _milestones;
    mapping(address => uint256[]) private _clientMilestones;
    mapping(address => uint256[]) private _freelancerMilestones;

    error ZeroAddress();
    error FreelancerIsClient();
    error InvalidAmount();
    error InvalidTitleLength(uint256 length);
    error InvalidWorkPeriod(uint32 workPeriodDays);
    error UnknownMilestone(uint256 id);
    error NotClient(uint256 id, address caller);
    error NotFreelancer(uint256 id, address caller);
    error InvalidStatus(uint256 id, Status actual);
    error DeadlineNotPassed(uint256 deadline);
    error SubmissionWindowClosed(uint256 deadline);

    event MilestoneCreated(
        uint256 indexed id,
        address indexed client,
        address indexed freelancer,
        uint256 amount,
        string title,
        uint64 workPeriodDays
    );
    event MilestoneFunded(
        uint256 indexed id, address indexed client, address indexed freelancer,
        uint256 amount, uint64 fundedAt
    );
    event WorkSubmitted(
        uint256 indexed id, address indexed client, address indexed freelancer,
        uint64 submittedAt
    );
    event SubmissionRetracted(
        uint256 indexed id, address indexed client, address indexed freelancer
    );
    event MilestoneReleased(
        uint256 indexed id, address indexed client, address indexed freelancer,
        uint256 amount
    );
    event MilestoneRefunded(
        uint256 indexed id, address indexed client, address indexed freelancer,
        uint256 amount
    );
    event MilestoneCancelled(
        uint256 indexed id, address indexed client, address indexed freelancer
    );

    /// @notice Selects the ERC-20 USDC contract; the address cannot later change.
    /// @param usdc_ Address of USDC (6 decimals) on the deployment network.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
    }

    /**
     * @notice Creates an unfunded milestone with msg.sender as its client.
     * @param freelancer The distinct, nonzero payment recipient and work submitter.
     * @param title A title containing 1 through 80 bytes.
     * @param amount Payment in raw USDC units, not whole tokens.
     * @param workPeriodDays Work period starting at funding, from 1 to 365 days.
     * @return id The zero-based milestone identifier.
     */
    function createMilestone(
        address freelancer,
        string calldata title,
        uint256 amount,
        uint32 workPeriodDays
    ) external nonReentrant returns (uint256 id) {
        if (freelancer == address(0)) revert ZeroAddress();
        if (freelancer == msg.sender) revert FreelancerIsClient();
        if (amount == 0) revert InvalidAmount();
        uint256 titleLength = bytes(title).length;
        if (titleLength == 0 || titleLength > 80) revert InvalidTitleLength(titleLength);
        if (workPeriodDays == 0 || workPeriodDays > 365) {
            revert InvalidWorkPeriod(workPeriodDays);
        }

        id = _milestones.length;
        _milestones.push(Milestone({
            client: msg.sender,
            freelancer: freelancer,
            amount: amount,
            title: title,
            status: Status.Created,
            workPeriodDays: uint64(workPeriodDays),
            fundedAt: 0,
            submittedAt: 0
        }));
        _clientMilestones[msg.sender].push(id);
        _freelancerMilestones[freelancer].push(id);
        emit MilestoneCreated(id, msg.sender, freelancer, amount, title, uint64(workPeriodDays));
    }

    /// @notice Client funds a Created milestone after approving this contract for USDC.
    function fundMilestone(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkClient(milestone, id);
        _checkStatus(milestone, id, Status.Created);

        milestone.status = Status.Funded;
        milestone.fundedAt = uint64(block.timestamp);
        emit MilestoneFunded(id, milestone.client, milestone.freelancer, milestone.amount, milestone.fundedAt);
        usdc.safeTransferFrom(milestone.client, address(this), milestone.amount);
    }

    /// @notice Freelancer submits work and starts the seven-day review period.
    /// @dev Submission is only possible up to and including the work deadline, so a
    /// freelancer cannot front-run the client's overdue recovery.
    function submitWork(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkFreelancer(milestone, id);
        _checkStatus(milestone, id, Status.Funded);
        uint256 deadline = uint256(milestone.fundedAt) + uint256(milestone.workPeriodDays) * 1 days;
        if (block.timestamp > deadline) revert SubmissionWindowClosed(deadline);

        milestone.status = Status.Submitted;
        milestone.submittedAt = uint64(block.timestamp);
        emit WorkSubmitted(id, milestone.client, milestone.freelancer, milestone.submittedAt);
    }

    /// @notice Freelancer withdraws a submission, returning to Funded status.
    /// @dev Clears the review clock but does not reset the original funding/work clock.
    function retractSubmission(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkFreelancer(milestone, id);
        _checkStatus(milestone, id, Status.Submitted);

        milestone.status = Status.Funded;
        milestone.submittedAt = 0;
        emit SubmissionRetracted(id, milestone.client, milestone.freelancer);
    }

    /// @notice Client approves a currently Submitted milestone and pays the freelancer.
    function approveAndRelease(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkClient(milestone, id);
        _checkStatus(milestone, id, Status.Submitted);
        _release(milestone, id);
    }

    /// @notice Client recovers funds strictly after the work deadline while Funded.
    /// @dev A retracted submission also restores eligibility under the original deadline.
    function reclaimFunds(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkClient(milestone, id);
        _checkStatus(milestone, id, Status.Funded);
        uint256 deadline = uint256(milestone.fundedAt) + uint256(milestone.workPeriodDays) * 1 days;
        if (block.timestamp <= deadline) revert DeadlineNotPassed(deadline);
        _refund(milestone, id);
    }

    /**
     * @notice Client recovers a Submitted milestone strictly after its claim grace period.
     * @dev The freelancer's claim window starts at submittedAt + REVIEW_PERIOD
     * (claiming requires a strictly later timestamp), with CLAIM_GRACE more time
     * before the client can recover funds. Recovery requires a timestamp strictly
     * greater than submittedAt + REVIEW_PERIOD + CLAIM_GRACE.
     * @param id The milestone identifier.
     */
    function reclaimStaleSubmission(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkClient(milestone, id);
        _checkStatus(milestone, id, Status.Submitted);
        uint256 deadline = uint256(milestone.submittedAt) + REVIEW_PERIOD + CLAIM_GRACE;
        if (block.timestamp <= deadline) revert DeadlineNotPassed(deadline);
        _refund(milestone, id);
    }

    /// @notice Freelancer receives payment strictly after an uninterrupted review period.
    function claimAfterReviewTimeout(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkFreelancer(milestone, id);
        _checkStatus(milestone, id, Status.Submitted);
        uint256 deadline = uint256(milestone.submittedAt) + REVIEW_PERIOD;
        if (block.timestamp <= deadline) revert DeadlineNotPassed(deadline);
        _release(milestone, id);
    }

    /// @notice Freelancer declines a Funded or Submitted milestone and refunds the client.
    function declineAndRefund(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkFreelancer(milestone, id);
        if (milestone.status != Status.Funded && milestone.status != Status.Submitted) {
            revert InvalidStatus(id, milestone.status);
        }
        _refund(milestone, id);
    }

    /// @notice Client cancels a milestone that has never been funded.
    function cancelMilestone(uint256 id) external nonReentrant {
        Milestone storage milestone = _getMilestone(id);
        _checkClient(milestone, id);
        _checkStatus(milestone, id, Status.Created);
        milestone.status = Status.Cancelled;
        emit MilestoneCancelled(id, milestone.client, milestone.freelancer);
    }

    /// @notice Returns the total number of milestones, including terminal ones.
    function milestoneCount() external view returns (uint256) {
        return _milestones.length;
    }

    /// @notice Returns milestone details; reverts for an unknown identifier.
    function getMilestone(uint256 id) external view returns (Milestone memory) {
        return _getMilestone(id);
    }

    /// @notice Returns all milestone identifiers created by a client, in creation order.
    function getClientMilestones(address client) external view returns (uint256[] memory) {
        return _clientMilestones[client];
    }

    /// @notice Returns all milestone identifiers assigned to a freelancer, in creation order.
    function getFreelancerMilestones(address freelancer) external view returns (uint256[] memory) {
        return _freelancerMilestones[freelancer];
    }

    function _getMilestone(uint256 id) private view returns (Milestone storage milestone) {
        if (id >= _milestones.length) revert UnknownMilestone(id);
        return _milestones[id];
    }

    function _checkClient(Milestone storage milestone, uint256 id) private view {
        if (msg.sender != milestone.client) revert NotClient(id, msg.sender);
    }

    function _checkFreelancer(Milestone storage milestone, uint256 id) private view {
        if (msg.sender != milestone.freelancer) revert NotFreelancer(id, msg.sender);
    }

    function _checkStatus(Milestone storage milestone, uint256 id, Status expected) private view {
        if (milestone.status != expected) revert InvalidStatus(id, milestone.status);
    }

    /// @dev Called only from nonReentrant entry points; effects precede the ERC-20 call.
    function _release(Milestone storage milestone, uint256 id) private {
        milestone.status = Status.Released;
        emit MilestoneReleased(id, milestone.client, milestone.freelancer, milestone.amount);
        usdc.safeTransfer(milestone.freelancer, milestone.amount);
    }

    /// @dev Called only from nonReentrant entry points; effects precede the ERC-20 call.
    function _refund(Milestone storage milestone, uint256 id) private {
        milestone.status = Status.Refunded;
        emit MilestoneRefunded(id, milestone.client, milestone.freelancer, milestone.amount);
        usdc.safeTransfer(milestone.client, milestone.amount);
    }
}
