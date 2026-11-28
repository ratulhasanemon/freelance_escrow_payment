# Milestone Escrow

A freelance milestone escrow on Arc Testnet. Clients create milestones with USDC amounts and fund them into escrow, freelancers mark work as submitted, and clients approve to release payment.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect a browser wallet and see your live USDC balance
- Create milestones with a title, freelancer address, USDC amount, and work period
- Fund Escrow (allow USDC, then fund) as the client
- Submit Work toggle for freelancers, which can be switched back before approval
- Approve & Release for clients
- Built-in safety exits: client reclaim after a missed deadline, freelancer claim after a 7 day review window, freelancer decline and refund
- Live transaction status with ArcScan links

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, ConnectKit, Solidity 0.8.28 with Foundry and OpenZeppelin.

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_ESCROW_ADDRESS`: address of the deployed `MilestoneEscrow` contract on Arc Testnet (public).

The contract takes the Arc Testnet USDC address as its only constructor argument. Test USDC is available from https://faucet.circle.com.
