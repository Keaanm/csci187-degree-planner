// Tests the order courses are listed in: by department, then by number.
import { describe, expect, it } from 'vitest';
import { Course, byCode } from '@/domain/Course';

const course = (code: string) => new Course({ code, title: code, description: '', units: 4 });
const sorted = (codes: string[]) => codes.map(course).toSorted(byCode).map((c) => c.code);

describe('byCode', () => {
  it('compares course numbers as numbers, not text', () => {
    expect(sorted(['CSCI 127', 'CSCI 10', 'CSCI 61'])).toEqual(['CSCI 10', 'CSCI 61', 'CSCI 127']);
  });

  it('orders by department first, then numbers with letters', () => {
    expect(sorted(['HIST 11A', 'ENGL 2A', 'CSCI 187', 'ENGL 1A'])).toEqual(['CSCI 187', 'ENGL 1A', 'ENGL 2A', 'HIST 11A']);
  });
});
