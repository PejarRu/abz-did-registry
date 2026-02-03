// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title ABZDID
 * @dev Educational DID Registry Contract implementing the did:abz method.
 * 
 * Design decisions:
 * - No PII stored on-chain (privacy by design per EU guidelines)
 * - Only stores URI + hash for off-chain DID Document integrity
 * - Pairwise identifiers via tag parameter to prevent correlation
 * - Controller-based access control for all mutations
 */
contract ABZDID {
    // =========================================================================
    // Structs
    // =========================================================================
    
    /**
     * @dev Represents a single DID record stored on-chain.
     * @param controller The EVM address controlling this DID
     * @param docURI IPFS or HTTP URI pointing to the DID Document
     * @param docHash keccak256 hash of the DID Document JSON (for integrity)
     * @param active Whether this DID is currently active
     * @param created_at Timestamp when the DID was created
     * @param updated_at Timestamp of last update
     */
    struct Record {
        address controller;
        string docURI;
        bytes32 docHash;
        bool active;
        uint256 created_at;
        uint256 updated_at;
    }
    
    // =========================================================================
    // State Variables
    // =========================================================================
    
    /**
     * @dev Main mapping: didId (keccak256) -> Record
     * didId is calculated as: keccak256(abi.encodePacked(controller, "|", tag))
     */
    mapping(bytes32 => Record) public records;
    
    // =========================================================================
    // Events
    // =========================================================================
    
    /**
     * @dev Emitted when a new DID is created
     */
    event DIDCreated(
        bytes32 indexed didId,
        address indexed controller,
        string docURI,
        bytes32 docHash
    );
    
    /**
     * @dev Emitted when a DID Document is updated
     */
    event DIDUpdated(
        bytes32 indexed didId,
        string newURI,
        bytes32 newHash
    );
    
    /**
     * @dev Emitted when the controller of a DID is rotated
     */
    event ControllerRotated(
        bytes32 indexed didId,
        address indexed oldController,
        address indexed newController
    );
    
    /**
     * @dev Emitted when a DID is deactivated
     */
    event DIDDeactivated(bytes32 indexed didId);
    
    // =========================================================================
    // Custom Errors
    // =========================================================================
    
    error DIDExists(bytes32 didId);
    error DIDNotFound(bytes32 didId);
    error NotController(address caller, bytes32 didId);
    error DIDInactive(bytes32 didId);
    error InvalidController(address controller);
    
    // =========================================================================
    // External Functions
    // =========================================================================
    
    /**
     * @dev Creates a new DID with the given tag, URI, and document hash.
     * 
     * @param tag The pairwise relationship tag (e.g., "banking", "healthcare")
     * @param docURI URI pointing to the off-chain DID Document
     * @param docHash keccak256 hash of the DID Document JSON
     */
    function createDID(
        string calldata tag,
        string calldata docURI,
        bytes32 docHash
    ) external {
        // Calculate the unique DID identifier
        bytes32 didId = _calculateDidId(msg.sender, tag);
        
        // Check that DID doesn't already exist
        if (records[didId].controller != address(0)) {
            revert DIDExists(didId);
        }
        
        // Create the record
        records[didId] = Record({
            controller: msg.sender,
            docURI: docURI,
            docHash: docHash,
            active: true,
            created_at: block.timestamp,
            updated_at: block.timestamp
        });
        
        emit DIDCreated(didId, msg.sender, docURI, docHash);
    }
    
    /**
     * @dev Resolves a DID to its full record data.
     * 
     * @param didId The DID identifier (bytes32)
     * @return controller The controlling address
     * @return docURI The URI to the DID Document
     * @return docHash The hash of the DID Document
     * @return active Whether the DID is active
     * @return created_at Creation timestamp
     * @return updated_at Last update timestamp
     */
    function resolve(bytes32 didId) 
        external 
        view 
        returns (
            address controller,
            string memory docURI,
            bytes32 docHash,
            bool active,
            uint256 created_at,
            uint256 updated_at
        ) 
    {
        Record storage record = records[didId];
        
        if (record.controller == address(0)) {
            revert DIDNotFound(didId);
        }
        
        return (
            record.controller,
            record.docURI,
            record.docHash,
            record.active,
            record.created_at,
            record.updated_at
        );
    }
    
    /**
     * @dev Updates the DID Document URI and hash.
     * Only the current controller can update.
     * 
     * @param didId The DID identifier
     * @param newURI New URI pointing to the updated DID Document
     * @param newHash New hash of the DID Document
     */
    function updateDocument(
        bytes32 didId,
        string calldata newURI,
        bytes32 newHash
    ) external {
        Record storage record = records[didId];
        
        if (record.controller == address(0)) {
            revert DIDNotFound(didId);
        }
        
        if (msg.sender != record.controller) {
            revert NotController(msg.sender, didId);
        }
        
        if (!record.active) {
            revert DIDInactive(didId);
        }
        
        record.docURI = newURI;
        record.docHash = newHash;
        record.updated_at = block.timestamp;
        
        emit DIDUpdated(didId, newURI, newHash);
    }
    
    /**
     * @dev Rotates the controller of a DID to a new address.
     * Only the current controller can rotate.
     * 
     * @param didId The DID identifier
     * @param newController The new controlling address
     */
    function rotateController(bytes32 didId, address newController) external {
        if (newController == address(0)) {
            revert InvalidController(address(0));
        }
        
        Record storage record = records[didId];
        
        if (record.controller == address(0)) {
            revert DIDNotFound(didId);
        }
        
        if (msg.sender != record.controller) {
            revert NotController(msg.sender, didId);
        }
        
        if (!record.active) {
            revert DIDInactive(didId);
        }
        
        address oldController = record.controller;
        record.controller = newController;
        record.updated_at = block.timestamp;
        
        emit ControllerRotated(didId, oldController, newController);
    }
    
    /**
     * @dev Deactivates a DID, making it no longer resolvable.
     * Only the current controller can deactivate.
     * 
     * @param didId The DID identifier
     */
    function deactivate(bytes32 didId) external {
        Record storage record = records[didId];
        
        if (record.controller == address(0)) {
            revert DIDNotFound(didId);
        }
        
        if (msg.sender != record.controller) {
            revert NotController(msg.sender, didId);
        }
        
        record.active = false;
        record.updated_at = block.timestamp;
        
        emit DIDDeactivated(didId);
    }
    
    // =========================================================================
    // Public View Functions
    // =========================================================================
    
    /**
     * @dev Checks if a DID exists (has been created).
     * 
     * @param didId The DID identifier
     * @return bool True if the DID exists
     */
    function exists(bytes32 didId) external view returns (bool) {
        return records[didId].controller != address(0);
    }
    
    /**
     * @dev Checks if a DID is active.
     * 
     * @param didId The DID identifier
     * @return bool True if the DID is active
     */
    function isActive(bytes32 didId) external view returns (bool) {
        return records[didId].active;
    }
    
    // =========================================================================
    // Internal Functions
    // =========================================================================
    
    /**
     * @dev Calculates the DID identifier from controller address and tag.
     * 
     * The didId is computed as: keccak256(abi.encodePacked(controller, "|", tag))
     * This creates a unique identifier for each (controller, tag) pair,
     * enabling pairwise identifiers for privacy.
     * 
     * @param controller The EVM address of the DID controller
     * @param tag The relationship tag (e.g., "bank", "employer")
     * @return bytes32 The calculated DID identifier
     */
    function _calculateDidId(address controller, string calldata tag) 
        internal 
        pure 
        returns (bytes32) 
    {
        return keccak256(abi.encodePacked(controller, "|", tag));
    }
}
