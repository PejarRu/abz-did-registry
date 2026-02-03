# ABZ DID Registry

Educational implementation of a DID (Decentralized Identifier) Method called `did:abz`.

## What is `did:abz`?

The `did:abz` method is a minimal, educational DID method implemented on Ethereum that demonstrates the core concepts of decentralized identifiers:

- **Self-controlled**: The subject controls their own identifiers without needing a central authority
- **Privacy-preserving**: No PII (Personally Identifiable Information) stored on-chain
- **Pairwise**: Different identifiers per relationship to prevent correlation

### DID Syntax

```
did:abz:<address>:<tag>
```

Where:
- `<address>`: EVM address of the DID controller
- `<tag>`: Relationship identifier (e.g., "banking", "healthcare", "employer")

### Why Pairwise Identifiers?

Pairwise identifiers prevent correlation between different relationships. If you use the same DID with your bank, employer, and healthcare provider, they could link all your activities together. With pairwise identifiers:

- Your bank sees: `did:abz:0x...:banking`
- Your employer sees: `did:abz:0x...:employer`
- Your healthcare provider sees: `did:abz:0x...:healthcare`

None of them can tell these DIDs belong to the same person.

## Architecture

### On-Chain (Solidity Contract)

The smart contract stores only:
- Controller address
- URI to the off-chain DID Document (IPFS or HTTP)
- Hash of the DID Document (for integrity verification)
- Active status and timestamps

**No PII is stored on-chain** - this is by design per EU privacy guidelines.

### Off-Chain (DID Document)

The actual DID Document is stored off-chain (IPFS, HTTP, etc.) and contains:
- Verification methods (public keys)
- Authentication methods
- Service endpoints

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Compile contracts
npm run compile

# Run tests
npm test
```

### Local Development with Hardhat Node

**Important**: Run these commands in **separate terminals**:

```bash
# Terminal 1: Start Hardhat local node
npx hardhat node

# Terminal 2: Deploy contract (wait ~3 seconds for node to be ready)
npx ts-node scripts/deploy.ts
```

**After deployment**, the contract address will be saved to `deployment.json` in the project root. Other scripts read this file automatically.

```bash
# Verify deployment
cat deployment.json
# Output:
# {
#   "address": "0x1234...",
#   "network": "hardhat",
#   "deployedAt": "2026-02-03T..."
# }
```

**If scripts can't find the contract**, set it manually:
```bash
export CONTRACT_ADDRESS=0xYourContractAddress
```

## Usage

### Step 1: Calculate DID Document Hash

First, create your DID Document JSON file, then calculate its hash:

```bash
npx ts-node scripts/hash.ts examples/did_document_example.json
```

This outputs the keccak256 hash you'll need when creating the DID.

### Step 2: Create a DID

```bash
npx ts-node scripts/create.ts \
  --tag "banking" \
  --uri "ipfs://QmYourCIDHere" \
  --hash "0x1234..."
```

### Step 3: Resolve a DID

```bash
npx ts-node scripts/resolve.ts --did 0xabcd...
```

### Step 4: Update DID Document

```bash
npx ts-node scripts/update.ts \
  --did 0xabcd... \
  --uri "ipfs://QmNewCID" \
  --hash "0x5678..."
```

### Step 5: Rotate Controller

```bash
npx ts-node scripts/rotate.ts \
  --did 0xabcd... \
  --newController 0xNewAddress
```

### Step 6: Deactivate DID

```bash
npx ts-node scripts/deactivate.ts --did 0xabcd...
```

## Scripts Reference

| Script                   | Description                  |
| ------------------------ | ---------------------------- |
| `npm run compile`        | Compile Solidity contracts   |
| `npm test`               | Run test suite               |
| `npm run node`           | Start Hardhat local node     |
| `npm run deploy:local`   | Deploy to local Hardhat node |
| `npm run deploy:sepolia` | Deploy to Sepolia testnet    |

### CLI Scripts

| Script          | Usage               |
| --------------- | ------------------- |
| `deploy.ts`     | Deploy the contract |
| `create.ts`     | Create a new DID    |
| `resolve.ts`    | Resolve a DID       |
| `update.ts`     | Update DID Document |
| `rotate.ts`     | Rotate controller   |
| `deactivate.ts` | Deactivate a DID    |
| `hash.ts`       | Calculate JSON hash |

## Troubleshooting

### Common Errors

#### "Contract address not found"

**Error:**
```
Error: Contract address not found.
Please deploy the contract first: npx ts-node scripts/deploy.ts
```

**Solution:**
1. Make sure the Hardhat node is running: `npm run node`
2. Deploy the contract: `npm run deploy:local`
3. Check that `deployment.json` was created in the project root

#### "DIDNotFound" when trying to create/update

**Error:**
```
Error: VM Exception while processing transaction: reverted with custom error 'DIDNotFound(...)'
```

**Solution:**
1. Verify you're using the correct `didId` (bytes32 format)
2. Make sure the DID was created by the current signer
3. Check that the DID is still active (not deactivated)

#### "NotController" error

**Error:**
```
Error: VM Exception while processing transaction: reverted with custom error 'NotController(...)'
```

**Solution:**
1. Only the controller address can modify a DID
2. Make sure you're using the correct wallet/signer
3. If you rotated the controller, use the new address

#### Tests failing with hash mismatch

**Error:**
```
AssertionError: expected '0x...' to equal '0x...'
```

**Solution:**
1. The test helper uses the same hash calculation as the contract
2. Make sure you're using `ethers.keccak256` with proper encoding
3. Run tests with: `npm test`

### Getting the Correct didId

The `didId` is calculated as:
```
didId = keccak256(abi.encodePacked(controller, "|", tag))
```

You can get it from:
1. The output of `create.ts` script
2. The `DIDCreated` event log
3. Calculate manually using ethers.js

### Verifying Deployment

After deployment, verify the contract:

```bash
# Check deployment.json was created
cat deployment.json

# Should show:
# {
#   "address": "0x...",
#   "network": "hardhat",
#   "deployedAt": "..."
# }
```

## Deployment File

After running `npm run deploy:local` or `npm run deploy:sepolia`, a `deployment.json` file is created in the project root:

```json
{
  "address": "0x1234...",
  "network": "hardhat",
  "deployedAt": "2026-02-03T18:00:00.000Z",
  "transactionHash": "0xabcd..."
}
```

All CLI scripts automatically read this file to get the contract address. If you need to set it manually:

```bash
# Option 1: Set environment variable
export CONTRACT_ADDRESS=0xYourContractAddress

# Option 2: Create deployment.json manually
echo '{"address":"0xYourContractAddress","network":"hardhat"}' > deployment.json
```

## Privacy Notes

⚠️ **Important**: This is an educational implementation. When using in production:

1. **Never put PII in the DID Document** - Names, emails, etc. should not be on-chain or in publicly accessible locations
2. **Use off-chain storage** - IPFS with access control, or encrypted storage
3. **Consider selective disclosure** - For GDPR compliance, implement mechanisms to share only necessary attributes
4. **Legal considerations** - Understand the regulatory requirements in your jurisdiction

## Deploying to Sepolia Testnet

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Add your configuration:
   ```env
   RPC_URL=https://rpc.sepolia.org
   PRIVATE_KEY=your_private_key_here
   ETHERSCAN_API_KEY=your_etherscan_key_here
   ```

3. Deploy:
   ```bash
   npm run deploy:sepolia
   ```

## Contract Functions

| Function                                 | Description            |
| ---------------------------------------- | ---------------------- |
| `createDID(tag, docURI, docHash)`        | Create a new DID       |
| `resolve(didId)`                         | Get DID record         |
| `updateDocument(didId, newURI, newHash)` | Update DID Document    |
| `rotateController(didId, newController)` | Change controller      |
| `deactivate(didId)`                      | Deactivate DID         |
| `exists(didId)`                          | Check if DID exists    |
| `isActive(didId)`                        | Check if DID is active |

## Events

| Event               | Parameters                          |
| ------------------- | ----------------------------------- |
| `DIDCreated`        | didId, controller, docURI, docHash  |
| `DIDUpdated`        | didId, newURI, newHash              |
| `ControllerRotated` | didId, oldController, newController |
| `DIDDeactivated`    | didId                               |

## Testing

The test suite covers:

- ✅ DID creation and resolution
- ✅ Document updates
- ✅ Controller rotation with permission checks
- ✅ Deactivation
- ✅ Access control (only controller can modify)
- ✅ Error handling (DIDNotFound, NotController, etc.)
- ✅ Edge cases (empty tags, special characters)

Run tests:
```bash
npm test
```

## File Structure

```
abz-did-registry/
├── contracts/
│   └── ABZDID.sol          # Main contract
├── scripts/
│   ├── deploy.ts           # Deploy script
│   ├── create.ts           # Create DID
│   ├── resolve.ts          # Resolve DID
│   ├── update.ts           # Update document
│   ├── rotate.ts           # Rotate controller
│   ├── deactivate.ts       # Deactivate DID
│   └── hash.ts             # Calculate JSON hash
├── test/
│   └── ABZDID.test.ts      # Test suite
├── examples/
│   └── did_document_example.json
├── docs/
│   └── Informe_Practica2.md
├── hardhat.config.ts
├── tsconfig.json
├── package.json
└── README.md
```

## License

MIT
