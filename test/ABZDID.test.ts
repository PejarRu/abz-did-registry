import { ethers } from "hardhat";
import { expect } from "chai";

describe("ABZDID", function () {
  let abzDid: any;
  let owner: any;
  let addr1: any;
  let addr2: any;

  // Helper to calculate didId - must match contract's _calculateDidId
  // Contract uses: keccak256(abi.encodePacked(controller, "|", tag))
  function calculateDidId(controller: string, tag: string): string {
    // Convert to bytes and concatenate with "|" separator
    const controllerBytes = ethers.getBytes(controller);
    const separatorBytes = new TextEncoder().encode("|");
    const tagBytes = new TextEncoder().encode(tag);

    // Concatenate all bytes
    const combined = new Uint8Array(controllerBytes.length + separatorBytes.length + tagBytes.length);
    combined.set(controllerBytes, 0);
    combined.set(separatorBytes, controllerBytes.length);
    combined.set(tagBytes, controllerBytes.length + separatorBytes.length);

    return ethers.keccak256(combined);
  }

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();

    const ABZDID = await ethers.getContractFactory("ABZDID");
    abzDid = await ABZDID.deploy();
    await abzDid.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should deploy successfully", async function () {
      const address = await abzDid.getAddress();
      expect(address).to.be.properAddress;
    });

    it("Should have correct initial state", async function () {
      // No DIDs should exist initially
      const dummyDidId = ethers.ZeroHash;
      const exists = await abzDid.exists(dummyDidId);
      expect(exists).to.be.false;
    });
  });

  describe("createDID", function () {
    it("Should create a new DID successfully", async function () {
      const tag = "banking";
      const docURI = "ipfs://QmExample123";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes('{"test": "document"}'));

      const didId = calculateDidId(await owner.getAddress(), tag);

      await expect(abzDid.createDID(tag, docURI, docHash))
        .to.emit(abzDid, "DIDCreated")
        .withArgs(didId, await owner.getAddress(), docURI, docHash);

      // Verify the DID exists
      expect(await abzDid.exists(didId)).to.be.true;

      // Verify the DID is active
      expect(await abzDid.isActive(didId)).to.be.true;
    });

    it("Should store correct values when creating a DID", async function () {
      const tag = "healthcare";
      const docURI = "https://example.com/did-doc.json";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes('{"id": "did:abz:test"}'));

      await abzDid.createDID(tag, docURI, docHash);

      const didId = calculateDidId(await owner.getAddress(), tag);
      const [controller, resolvedURI, resolvedHash, active, created_at, updated_at] =
        await abzDid.resolve(didId);

      expect(controller).to.equal(await owner.getAddress());
      expect(resolvedURI).to.equal(docURI);
      expect(resolvedHash).to.equal(docHash);
      expect(active).to.be.true;
      expect(created_at).to.be.greaterThan(0);
      expect(updated_at).to.be.greaterThan(0);
    });

    it("Should reject creating a duplicate DID", async function () {
      const tag = "duplicate";
      const docURI = "ipfs://QmFirst";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("first"));

      await abzDid.createDID(tag, docURI, docHash);

      // Try to create the same DID again
      const docHash2 = ethers.keccak256(ethers.toUtf8Bytes("second"));
      await expect(abzDid.createDID(tag, "ipfs://QmSecond", docHash2))
        .to.be.revertedWithCustomError(abzDid, "DIDExists");
    });

    it("Should allow different tags for the same controller", async function () {
      const tag1 = "banking";
      const tag2 = "healthcare";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag1, "ipfs://Qm1", docHash);
      await abzDid.createDID(tag2, "ipfs://Qm2", docHash);

      const didId1 = calculateDidId(await owner.getAddress(), tag1);
      const didId2 = calculateDidId(await owner.getAddress(), tag2);

      expect(didId1).to.not.equal(didId2);
      expect(await abzDid.exists(didId1)).to.be.true;
      expect(await abzDid.exists(didId2)).to.be.true;
    });

    it("Should allow different controllers with the same tag", async function () {
      const tag = "shared";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      // Owner creates a DID
      await abzDid.createDID(tag, "ipfs://Qm1", docHash);

      // Another address creates their own DID with the same tag
      const abzDidAddr1 = abzDid.connect(addr1);
      await abzDidAddr1.createDID(tag, "ipfs://Qm2", docHash);

      const didIdOwner = calculateDidId(await owner.getAddress(), tag);
      const didIdAddr1 = calculateDidId(await addr1.getAddress(), tag);

      expect(didIdOwner).to.not.equal(didIdAddr1);
    });
  });

  describe("resolve", function () {
    it("Should resolve an existing DID", async function () {
      const tag = "test";
      const docURI = "ipfs://QmTest";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("test-doc"));

      await abzDid.createDID(tag, docURI, docHash);

      const didId = calculateDidId(await owner.getAddress(), tag);
      const [controller, resolvedURI, resolvedHash, active, created_at, updated_at] =
        await abzDid.resolve(didId);

      expect(controller).to.equal(await owner.getAddress());
      expect(resolvedURI).to.equal(docURI);
      expect(resolvedHash).to.equal(docHash);
      expect(active).to.be.true;
    });

    it("Should revert when resolving a non-existent DID", async function () {
      const nonExistentDidId = ethers.keccak256(ethers.toUtf8Bytes("non-existent"));

      await expect(abzDid.resolve(nonExistentDidId))
        .to.be.revertedWithCustomError(abzDid, "DIDNotFound");
    });
  });

  describe("updateDocument", function () {
    it("Should update document URI and hash", async function () {
      const tag = "update-test";
      const originalHash = ethers.keccak256(ethers.toUtf8Bytes("original"));
      const newHash = ethers.keccak256(ethers.toUtf8Bytes("updated"));

      await abzDid.createDID(tag, "ipfs://QmOriginal", originalHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await expect(abzDid.updateDocument(didId, "ipfs://QmUpdated", newHash))
        .to.emit(abzDid, "DIDUpdated")
        .withArgs(didId, "ipfs://QmUpdated", newHash);

      const [, , resolvedHash, , , updated_at] = await abzDid.resolve(didId);
      expect(resolvedHash).to.equal(newHash);
    });

    it("Should revert when non-controller tries to update", async function () {
      const tag = "non-controller-update";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      const abzDidAddr1 = abzDid.connect(addr1);
      await expect(abzDidAddr1.updateDocument(didId, "ipfs://Qm2", docHash))
        .to.be.revertedWithCustomError(abzDid, "NotController");
    });

    it("Should revert when updating an inactive DID", async function () {
      const tag = "inactive-update";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await abzDid.deactivate(didId);

      const newHash = ethers.keccak256(ethers.toUtf8Bytes("new"));
      await expect(abzDid.updateDocument(didId, "ipfs://Qm2", newHash))
        .to.be.revertedWithCustomError(abzDid, "DIDInactive");
    });
  });

  describe("rotateController", function () {
    it("Should rotate controller to a new address", async function () {
      const tag = "rotate-test";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await expect(abzDid.rotateController(didId, await addr1.getAddress()))
        .to.emit(abzDid, "ControllerRotated")
        .withArgs(didId, await owner.getAddress(), await addr1.getAddress());

      const [controller] = await abzDid.resolve(didId);
      expect(controller).to.equal(await addr1.getAddress());
    });

    it("Should allow new controller to perform actions after rotation", async function () {
      const tag = "rotate-action";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      // Rotate to addr1
      await abzDid.rotateController(didId, await addr1.getAddress());

      // Now addr1 should be able to update
      const abzDidAddr1 = abzDid.connect(addr1);
      const newHash = ethers.keccak256(ethers.toUtf8Bytes("updated"));
      await abzDidAddr1.updateDocument(didId, "ipfs://Qm2", newHash);

      const [, , resolvedHash] = await abzDid.resolve(didId);
      expect(resolvedHash).to.equal(newHash);
    });

    it("Should revert when non-controller tries to rotate", async function () {
      const tag = "non-controller-rotate";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      const abzDidAddr1 = abzDid.connect(addr1);
      await expect(abzDidAddr1.rotateController(didId, await addr2.getAddress()))
        .to.be.revertedWithCustomError(abzDid, "NotController");
    });

    it("Should revert when rotating to zero address", async function () {
      const tag = "zero-rotate";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await expect(abzDid.rotateController(didId, ethers.ZeroAddress))
        .to.be.revertedWithCustomError(abzDid, "InvalidController");
    });

    it("Should revert when rotating an inactive DID", async function () {
      const tag = "inactive-rotate";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await abzDid.deactivate(didId);

      await expect(abzDid.rotateController(didId, await addr1.getAddress()))
        .to.be.revertedWithCustomError(abzDid, "DIDInactive");
    });
  });

  describe("deactivate", function () {
    it("Should deactivate a DID", async function () {
      const tag = "deactivate-test";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await expect(abzDid.deactivate(didId))
        .to.emit(abzDid, "DIDDeactivated")
        .withArgs(didId);

      expect(await abzDid.isActive(didId)).to.be.false;
    });

    it("Should revert when non-controller tries to deactivate", async function () {
      const tag = "non-controller-deactivate";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      const abzDidAddr1 = abzDid.connect(addr1);
      await expect(abzDidAddr1.deactivate(didId))
        .to.be.revertedWithCustomError(abzDid, "NotController");
    });

    it("Should prevent resolution of deactivated DID", async function () {
      const tag = "deactivated-resolve";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);
      const didId = calculateDidId(await owner.getAddress(), tag);

      await abzDid.deactivate(didId);

      // Resolution should still work but show inactive
      const [, , , active] = await abzDid.resolve(didId);
      expect(active).to.be.false;
    });
  });

  describe("Edge Cases", function () {
    it("Should handle empty tag", async function () {
      const tag = "";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);

      const didId = calculateDidId(await owner.getAddress(), tag);
      expect(await abzDid.exists(didId)).to.be.true;
    });

    it("Should handle special characters in tag", async function () {
      const tag = "bank:account|relation";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, "ipfs://Qm1", docHash);

      const didId = calculateDidId(await owner.getAddress(), tag);
      expect(await abzDid.exists(didId)).to.be.true;
    });

    it("Should handle long URI", async function () {
      const tag = "long-uri";
      const longURI = "https://example.com/very/long/path/to/did/document/that/might/be/used/in/production";
      const docHash = ethers.keccak256(ethers.toUtf8Bytes("doc"));

      await abzDid.createDID(tag, longURI, docHash);

      const didId = calculateDidId(await owner.getAddress(), tag);
      const [, resolvedURI] = await abzDid.resolve(didId);
      expect(resolvedURI).to.equal(longURI);
    });
  });
});
