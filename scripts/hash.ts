import fs from "fs";
import path from "path";
import { ethers } from "ethers";

/**
 * @title Hash Calculator Script
 * @dev Calculates keccak256 hash of a JSON file for DID Document integrity.
 * 
 * Usage:
 *   npx ts-node scripts/hash.ts <file-path>
 * 
 * Example:
 *   npx ts-node scripts/hash.ts examples/did_document_example.json
 */
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log("Usage: npx ts-node scripts/hash.ts <file-path>");
    console.log("");
    console.log("Arguments:");
    console.log("  file-path  Path to the JSON file to hash");
    console.log("");
    console.log("Example:");
    console.log("  npx ts-node scripts/hash.ts examples/did_document_example.json");
    process.exit(1);
  }
  
  const filePath = args[0];
  const absolutePath = path.isAbsolute(filePath) 
    ? filePath 
    : path.join(process.cwd(), filePath);
  
  if (!fs.existsSync(absolutePath)) {
    console.error(`Error: File not found: ${absolutePath}`);
    process.exit(1);
  }
  
  // Read and validate JSON
  let fileContent: string;
  try {
    fileContent = fs.readFileSync(absolutePath, "utf-8");
    JSON.parse(fileContent); // Validate JSON
  } catch (error: any) {
    console.error(`Error reading or parsing JSON: ${error.message}`);
    process.exit(1);
  }
  
  // Calculate keccak256 hash
  const hash = ethers.keccak256(ethers.toUtf8Bytes(fileContent));
  
  console.log("========================================");
  console.log("DID Document Hash Calculator");
  console.log("========================================");
  console.log(`File: ${absolutePath}`);
  console.log(`Hash: ${hash}`);
  console.log("========================================\n");
  
  console.log("Use this hash when creating or updating a DID:");
  console.log(`  npx ts-node scripts/create.ts --tag "example" --uri "ipfs://..." --hash ${hash}`);
  console.log("");
  
  // Also show the hash as bytes32 (without 0x prefix)
  console.log("As bytes32 (without 0x prefix):");
  console.log(`  ${hash.slice(2)}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
