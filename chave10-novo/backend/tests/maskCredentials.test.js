const { maskCredentials } = require('../src/utils/sanitizer');

console.log('=== Testing maskCredentials() ===\n');

let passed = 0;
let failed = 0;

function test(input, shouldNotContain, name) {
  const result = maskCredentials(input);
  const passes = !shouldNotContain.some(word => result.toLowerCase().includes(word.toLowerCase()));
  
  if (passes) {
    console.log(`✓ ${name}`);
    passed++;
  } else {
    console.log(`✗ ${name}`);
    console.log(`  Input:  ${input}`);
    console.log(`  Output: ${result}`);
    console.log(`  Should not contain: ${shouldNotContain.join(', ')}`);
    failed++;
  }
}

// Test 1: PostgreSQL connection string with abc and def
test(
  'postgresql://postgres.x:abc@def@host:5432/postgres',
  ['abc', 'def'],
  'PostgreSQL URL masking (abc and def removed)'
);

// Test 2: Postgres protocol variant
test(
  'postgres://u:p@h/db',
  ['u:p', ':p@'],
  'Postgres protocol variant masking'
);

// Test 3: Complex password with special chars
test(
  'postgresql://user:p@ssw0rd!@localhost:5432/mydb',
  ['p@ssw0rd!'],
  'Complex password masking'
);

// Test 4: Ensure connection string still has *** 
const result1 = maskCredentials('postgresql://postgres.x:abc@def@host:5432/postgres');
if (result1.includes('***:***@')) {
  console.log('✓ PostgreSQL output contains ***:***@');
  passed++;
} else {
  console.log('✗ PostgreSQL output missing ***:***@');
  console.log(`  Got: ${result1}`);
  failed++;
}

// Test 5: Ensure postgres:// also works
const result2 = maskCredentials('postgres://user:pass@host/db');
if (result2.includes('***:***@') && !result2.includes('pass')) {
  console.log('✓ Postgres protocol masked correctly');
  passed++;
} else {
  console.log('✗ Postgres protocol not masked');
  console.log(`  Got: ${result2}`);
  failed++;
}

console.log(`\n=== Summary ===`);
console.log(`✓ Passed: ${passed}`);
console.log(`✗ Failed: ${failed}`);

process.exit(failed > 0 ? 1 : 0);
