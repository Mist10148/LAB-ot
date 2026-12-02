import * as matchers from '@testing-library/jest-dom/matchers'
import { expect } from 'vitest'

// Register jest-dom matchers on Vitest's own `expect` instance.
expect.extend(matchers)
