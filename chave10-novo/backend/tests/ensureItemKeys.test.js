const { ensureItemKeys } = require('../src/utils/itemKeys');

// Test utilities
let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    testsPassed++;
    console.log(`✓ ${message}`);
  } else {
    testsFailed++;
    console.log(`✗ ${message}`);
  }
}

function isValidUUID(value) {
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return UUID_REGEX.test(value);
}

console.log('=== Testing ensureItemKeys() ===\n');

// Test 1: Empty array
console.log('Test 1: Empty array');
const result1 = ensureItemKeys([]);
assert(Array.isArray(result1), 'Returns array');
assert(result1.length === 0, 'Returns empty array');
console.log('');

// Test 2: Null input
console.log('Test 2: Null input');
const result2 = ensureItemKeys(null);
assert(Array.isArray(result2), 'Returns array');
assert(result2.length === 0, 'Returns empty array for null');
console.log('');

// Test 3: Undefined input
console.log('Test 3: Undefined input');
const result3 = ensureItemKeys(undefined);
assert(Array.isArray(result3), 'Returns array');
assert(result3.length === 0, 'Returns empty array for undefined');
console.log('');

// Test 4: Non-array input
console.log('Test 4: Non-array input');
const result4 = ensureItemKeys({ foo: 'bar' });
assert(Array.isArray(result4), 'Returns array');
assert(result4.length === 0, 'Returns empty array for non-array');
console.log('');

// Test 5: Items without item_key property
console.log('Test 5: Items without item_key property');
const items5 = [
  { nome: 'Item 1', concluido: false },
  { nome: 'Item 2', concluido: true }
];
const result5 = ensureItemKeys(items5);
assert(result5.length === 2, 'Returns 2 items');
assert(isValidUUID(result5[0].item_key), 'First item has valid UUID');
assert(isValidUUID(result5[1].item_key), 'Second item has valid UUID');
assert(result5[0].nome === 'Item 1', 'First item preserves nome');
assert(result5[1].concluido === true, 'Second item preserves concluido');
console.log('');

// Test 6: Items with valid item_key (should NOT change)
console.log('Test 6: Items with valid item_key (should NOT change)');
const uuid1 = '550e8400-e29b-41d4-a716-446655440000';
const uuid2 = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const items6 = [
  { nome: 'Item A', item_key: uuid1, concluido: false },
  { nome: 'Item B', item_key: uuid2, concluido: true }
];
const result6 = ensureItemKeys(items6);
assert(result6.length === 2, 'Returns 2 items');
assert(result6[0].item_key === uuid1, 'First item_key preserved (uuid1)');
assert(result6[1].item_key === uuid2, 'Second item_key preserved (uuid2)');
console.log('');

// Test 7: Items with invalid item_key (should be regenerated)
console.log('Test 7: Items with invalid item_key (should be regenerated)');
const items7 = [
  { nome: 'Item X', item_key: 'invalid-uuid', concluido: false },
  { nome: 'Item Y', item_key: '123', concluido: true },
  { nome: 'Item Z', item_key: '', concluido: false }
];
const result7 = ensureItemKeys(items7);
assert(result7.length === 3, 'Returns 3 items');
assert(result7[0].item_key !== 'invalid-uuid', 'First item_key regenerated');
assert(isValidUUID(result7[0].item_key), 'First item_key is valid UUID');
assert(result7[1].item_key !== '123', 'Second item_key regenerated');
assert(isValidUUID(result7[1].item_key), 'Second item_key is valid UUID');
assert(result7[2].item_key !== '', 'Third item_key regenerated');
assert(isValidUUID(result7[2].item_key), 'Third item_key is valid UUID');
console.log('');

// Test 8: Mixed valid and invalid item_keys
console.log('Test 8: Mixed valid and invalid item_keys');
const uuid8 = '550e8400-e29b-41d4-a716-446655440001';
const items8 = [
  { nome: 'Valid', item_key: uuid8, concluido: false },
  { nome: 'Invalid', item_key: 'not-a-uuid', concluido: false },
  { nome: 'No Key', concluido: false }
];
const result8 = ensureItemKeys(items8);
assert(result8[0].item_key === uuid8, 'Valid item_key preserved');
assert(result8[1].item_key !== 'not-a-uuid', 'Invalid item_key regenerated');
assert(isValidUUID(result8[1].item_key), 'Regenerated item_key is valid UUID');
assert(isValidUUID(result8[2].item_key), 'Missing item_key gets generated UUID');
console.log('');

// Test 9: UUID case insensitivity
console.log('Test 9: UUID case insensitivity');
const uuidLower = '550e8400-e29b-41d4-a716-446655440002';
const uuidUpper = '550E8400-E29B-41D4-A716-446655440003';
const items9 = [
  { nome: 'Lower', item_key: uuidLower, concluido: false },
  { nome: 'Upper', item_key: uuidUpper, concluido: false }
];
const result9 = ensureItemKeys(items9);
assert(result9[0].item_key === uuidLower, 'Lowercase UUID preserved');
assert(result9[1].item_key === uuidUpper, 'Uppercase UUID preserved');
console.log('');

// Test 10: Property preservation
console.log('Test 10: Property preservation');
const items10 = [
  { 
    nome: 'Complex', 
    concluido: false, 
    observacao: 'Test obs',
    status: 'pendente',
    foto: null,
    extra_field: 'extra'
  }
];
const result10 = ensureItemKeys(items10);
assert(result10[0].nome === 'Complex', 'Nome preserved');
assert(result10[0].concluido === false, 'Concluido preserved');
assert(result10[0].observacao === 'Test obs', 'Observacao preserved');
assert(result10[0].status === 'pendente', 'Status preserved');
assert(result10[0].foto === null, 'Foto preserved');
assert(result10[0].extra_field === 'extra', 'Extra field preserved');
assert(isValidUUID(result10[0].item_key), 'item_key is valid UUID');
console.log('');

// Test 11: Large dataset
console.log('Test 11: Large dataset (100 items)');
const items11 = Array.from({ length: 100 }, (_, i) => ({
  nome: `Item ${i}`,
  concluido: i % 2 === 0,
  ...(i % 3 === 0 && { item_key: '550e8400-e29b-41d4-a716-446655440004' })
}));
const result11 = ensureItemKeys(items11);
assert(result11.length === 100, 'All 100 items returned');
let allHaveKeys = result11.every(item => isValidUUID(item.item_key));
assert(allHaveKeys, 'All items have valid item_keys');
let noKeyItemsGenerated = result11.filter((item, idx) => !items11[idx].item_key).every(item => isValidUUID(item.item_key));
assert(noKeyItemsGenerated, 'All generated keys are valid UUIDs');
console.log('');

// Test 12: Null item_key explicitly set
console.log('Test 12: Null item_key explicitly set');
const items12 = [
  { nome: 'Item', item_key: null, concluido: false }
];
const result12 = ensureItemKeys(items12);
assert(result12[0].item_key !== null, 'Null item_key regenerated');
assert(isValidUUID(result12[0].item_key), 'Generated key is valid UUID');
console.log('');

// Final Summary
console.log('\n=== Test Summary ===');
console.log(`✓ Passed: ${testsPassed}`);
console.log(`✗ Failed: ${testsFailed}`);
console.log(`Total: ${testsPassed + testsFailed}`);

if (testsFailed === 0) {
  console.log('\n✅ All tests passed!');
  process.exit(0);
} else {
  console.log(`\n❌ ${testsFailed} test(s) failed`);
  process.exit(1);
}
