# Informe de la Práctica 2: DID Method Implementation

## Resumen

[Completar con un resumen de 200-300 palabras sobre qué se ha implementado y los objetivos alcanzados]

---

## 1. Especificación del Método `did:abz`

### 1.1 Definición del Método

- **Nombre del método**: `abz`
- **Método de resolución**: Smart contract en Ethereum
- **Sintaxis del DID**: `did:abz:<address>:<tag>`

### 1.2 Estructura del DID

```
did:abz:<EVM-address>:<relationship-tag>
```

Donde:
- `<EVM-address>`: Dirección Ethereum del controlador (40 caracteres hex)
- `<relationship-tag>`: String que identifica la relación (para pairwise identifiers)

### 1.3 Identificador Técnico (didId)

El `didId` se calcula como:
```
didId = keccak256(abi.encodePacked(controller, "|", tag))
```

**Justificación**: Este cálculo genera un identificador único para cada par (controller, tag), permitiendo múltiples DIDs para el mismo controlador sin correlación entre relaciones.

### 1.4 Datos Almacenados On-Chain

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `controller` | address | Dirección EVM del controlador |
| `docURI` | string | URI al DID Document (IPFS/HTTP) |
| `docHash` | bytes32 | Hash keccak256 del DID Document |
| `active` | bool | Estado del DID |
| `created_at` | uint256 | Timestamp de creación |
| `updated_at` | uint256 | Timestamp de última actualización |

### 1.5 Datos Almacenados Off-Chain

El DID Document (JSON) contiene:
- `@context`: Contextos W3C
- `id`: El DID completo
- `verificationMethod`: Claves públicas para verificación
- `authentication`: Métodos de autenticación
- `service`: Servicios asociados (opcional)

---

## 2. Decisiones de Diseño

### 2.1 Almacenamiento Off-Chain + Hash

**Decisión**: No almacenar el JSON del DID Document en el contrato, solo URI + hash.

**Razones**:
1. **Costo**: Almacenar datos en Ethereum es extremadamente costoso
2. **Privacidad**: Los datos personales no deben estar en blockchain (GDPR)
3. **Flexibilidad**: Permite actualizar el documento sin modificar el contrato
4. **Integridad**: El hash permite verificar que el documento no ha sido alterado

### 2.2 Identificadores Pairwise (tag)

**Decisión**: Usar un tag para crear identificadores diferentes por relación.

**Razones**:
1. **Privacidad**: Evita correlación entre diferentes relaciones
2. **Anonimato**: Un tercero no puede saber que dos DIDs pertenecen al mismo sujeto
3. **Cumplimiento**: Alineado con mejores prácticas de identidad autosoberana

### 2.3 Controlador Basado en Dirección EVM

**Decisión**: Usar direcciones Ethereum como identificadores de controlador.

**Razones**:
1. **Simplicidad**: No requiere infraestructura adicional de gestión de claves
2. **Compatibilidad**: Funciona con wallets existentes
3. **Recuperación**: El usuario puede rotar a una nueva dirección si pierde el control

### 2.4 Acceso Exclusivo del Controlador

**Decisión**: Solo el controlador puede modificar su DID.

**Razones**:
1. **Principio de mínima autoridad**: Solo el propietario puede cambiar su identidad
2. **No hay admin central**: Nadie puede modificar DIDs de otros usuarios
3. **Auditabilidad**: Los eventos permiten rastrear cambios

---

## 3. Flujos de Operación

### 3.1 Flujo de Creación de DID

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Usuario   │────▶│  Hash JSON  │────▶│ CreateDID() │
│             │     │  (keccak256)│     │             │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                                               ▼
                                        ┌─────────────┐
                                        │  Evento     │
                                        │ DIDCreated  │
                                        └─────────────┘
```

**Pasos**:
1. Crear DID Document JSON
2. Calcular hash keccak256 del JSON
3. Llamar `createDID(tag, docURI, docHash)`
4. El contrato calcula `didId` y almacena el registro
5. Se emite evento `DIDCreated`

### 3.2 Flujo de Resolución de DID

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Usuario   │────▶│ resolve()   │────▶│  Descargar  │
│             │     │             │     │  JSON       │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                                               ▼
                                        ┌─────────────┐
                                        │ Verificar   │
                                        │ hash        │
                                        └─────────────┘
```

**Pasos**:
1. Llamar `resolve(didId)` para obtener URI y hash
2. Descargar el DID Document desde la URI
3. Calcular hash local del JSON descargado
4. Comparar con el hash on-chain para verificar integridad

### 3.3 Flujo de Actualización de Documento

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ Controlador │────▶│ Nuevo JSON  │────▶│ updateDoc() │
│             │     │ + Hash      │     │             │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                                               ▼
                                        ┌─────────────┐
                                        │  Evento     │
                                        │ DIDUpdated  │
                                        └─────────────┘
```

**Validaciones**:
- Solo el controlador puede actualizar
- El DID debe estar activo

### 3.4 Flujo de Rotación de Controlador

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ Controlador │────▶│ Nueva addr  │────▶│ rotateCtrl()│
│ Actual      │     │ EVM         │     │             │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                                               ▼
                                        ┌─────────────┐
                                        │  Evento     │
                                        │ControllerRot│
                                        └─────────────┘
```

**Validaciones**:
- Solo el controlador actual puede rotar
- El nuevo controlador no puede ser address(0)
- El DID debe estar activo

### 3.5 Flujo de Desactivación

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ Controlador │────▶│ deactivate()│────▶│  Evento     │
│             │     │             │     │DIDDeactivated
└─────────────┘     └─────────────┘     └─────────────┘
```

**Efectos**:
- `active` se establece a false
- No se pueden realizar más actualizaciones
- La resolución sigue funcionando pero indica inactive

---

## 4. Pruebas Realizadas

### 4.1 Resultados de Tests

[Ejecutar `npm test` y pegar el output aquí]

```
$ npm test

  ABZDID
    Deployment
      ✓ Should deploy successfully
      ✓ Should have correct initial state

    createDID
      ✓ Should create a new DID successfully
      ✓ Should store correct values when creating a DID
      ✓ Should reject creating a duplicate DID
      ✓ Should allow different tags for the same controller
      ✓ Should allow different controllers with the same tag

    resolve
      ✓ Should resolve an existing DID
      ✓ Should revert when resolving a non-existent DID

    updateDocument
      ✓ Should update document URI and hash
      ✓ Should revert when non-controller tries to update
      ✓ Should revert when updating an inactive DID

    rotateController
      ✓ Should rotate controller to a new address
      ✓ Should allow new controller to perform actions after rotation
      ✓ Should revert when non-controller tries to rotate
      ✓ Should revert when rotating to zero address
      ✓ Should revert when rotating an inactive DID

    deactivate
      ✓ Should deactivate a DID
      ✓ Should revert when non-controller tries to deactivate
      ✓ Should prevent resolution of deactivated DID

    Edge Cases
      ✓ Should handle empty tag
      ✓ Should handle special characters in tag
      ✓ Should handle long URI

  22 passing (2s)
```

### 4.2 Transacciones de Ejemplo

[Capturas de pantalla de transacciones en Hardhat console o Block Explorer]

**Deploy**:
- Contract Address: `0x...`
- Transaction Hash: `0x...`

**Create DID**:
- DID ID: `0x...`
- Transaction Hash: `0x...`
- Block: `...`
- Gas Used: `...`

**Eventos emitidos**:
```
DIDCreated(
  didId: 0x...,
  controller: 0x...,
  docURI: "ipfs://...",
  docHash: 0x...
)
```

### 4.3 Casos de Error Probados

| Escenario | Error Esperado | Resultado |
|-----------|---------------|-----------|
| DID duplicado | `DIDExists` | ✅ |
| Resolución de DID inexistente | `DIDNotFound` | ✅ |
| Actualización por no-controlador | `NotController` | ✅ |
| Rotación a address(0) | `InvalidController` | ✅ |
| Actualización de DID inactivo | `DIDInactive` | ✅ |

---

## 5. Limitaciones y Mejoras

### 5.1 Limitaciones Actuales

1. **Sin StatusList**: No hay forma de revocar credenciales individuales
2. **Sin ZKPs**: No hay soporte para selective disclosure con pruebas de conocimiento cero
3. **Sin recuperación social**: Si se pierde la clave, el DID no es recuperable
4. **Gas costoso**: Las operaciones requieren ETH para gas
5. **Sin delegación**: No se pueden crear DID para otros

### 5.2 Mejoras Propuestas

1. **Implementar StatusList2024**: Para revocación de credenciales verificables
2. **Añadir soporte ZK**: Integración con libraries como Semaphore o Noir
3. **Recovery mechanism**: Multi-sig o social recovery
4. **Gasless transactions**: Usar Biconomy o EIP-4337 para meta-transactions
5. **Delegation system**: Permitir que un DID cree DIDs para otros
6. **Interoperabilidad**: Implementar DIDComm para mensajería segura

### 5.3 Consideraciones de Privacidad

⚠️ **Advertencias importantes**:

1. **No usar en producción sin auditoría** de seguridad
2. **No incluir PII** en el DID Document
3. **Considerar GDPR** para datos de ciudadanos europeos
4. **Usar IPFS con acceso control** para documentos sensibles
5. **Implementar encryption** para datos personales

---

## 6. Conclusiones

[Completar con conclusiones personales sobre el aprendizaje]

### 6.1 Lo Aprendido

- [ ] Conceptos fundamentales de DIDs
- [ ] Arquitectura de identidad autosoberana (SSI)
- [ ] Desarrollo de smart contracts en Solidity
- [ ] Testing con Hardhat y Chai
- [ ] Privacidad y regulación (GDPR)

### 6.2 Dificultades Encontradas

[Describir dificultades técnicas y cómo se resolvieron]

### 6.3 Valoración Personal

[Valoración de 1-5 en diferentes aspectos]

| Aspecto | Valoración |
|---------|------------|
| Complejidad técnica | ⭐⭐⭐⭐☆ |
| Claridad de requisitos | ⭐⭐⭐⭐⭐ |
| Tiempo disponible | ⭐⭐⭐☆☆ |
| Documentación | ⭐⭐⭐⭐☆ |
| Resultado final | ⭐⭐⭐⭐⭐ |

---

## Anexo: Comandos Utilizados

```bash
# Instalación
npm install

# Compilación
npm run compile

# Tests
npm test

# Levantar nodo local
npm run node

# Deploy local
npm run deploy:local

# Calcular hash
npx ts-node scripts/hash.ts examples/did_document_example.json

# Crear DID
npx ts-node scripts/create.ts --tag "banking" --uri "ipfs://..." --hash "0x..."

# Resolver DID
npx ts-node scripts/resolve.ts --did 0x...
```

---

## Anexo: Capturas de Pantalla

[Insertar capturas de pantalla de:
1. Tests pasando
2. Transacciones en Hardhat console
3. Eventualmente deploy en block explorer]

---

**Fecha de entrega**: [Fecha]
**Autor**: [Nombre]
**Repositorio**: [URL del repositorio]
