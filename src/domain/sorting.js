import { DomainError } from './errors.js';

function validateComparator(compare) {
  if (typeof compare !== 'function') throw new DomainError('compare must be a function', 'VALIDATION');
}

export function mergeSort(items, compare) {
  if (!Array.isArray(items)) throw new DomainError('items must be an array', 'VALIDATION');
  validateComparator(compare);
  if (items.length < 2) return items.slice();

  const middle = Math.floor(items.length / 2);
  const left = mergeSort(items.slice(0, middle), compare);
  const right = mergeSort(items.slice(middle), compare);
  const merged = [];
  let leftIndex = 0;
  let rightIndex = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    // Taking from the left on equality preserves the original order (stability).
    if (compare(left[leftIndex], right[rightIndex]) <= 0) {
      merged.push(left[leftIndex]);
      leftIndex += 1;
    } else {
      merged.push(right[rightIndex]);
      rightIndex += 1;
    }
  }
  while (leftIndex < left.length) {
    merged.push(left[leftIndex]);
    leftIndex += 1;
  }
  while (rightIndex < right.length) {
    merged.push(right[rightIndex]);
    rightIndex += 1;
  }
  return merged;
}
