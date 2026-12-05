import { config } from 'dotenv'

// Load test environment variables
config({ path: '.env.test' })

// Set test environment
process.env.NODE_ENV = 'test'

// Suppress console output during tests
const originalLog = console.log
const originalError = console.error

beforeAll(() => {
  console.log = jest.fn()
  console.error = jest.fn()
})

afterAll(() => {
  console.log = originalLog
  console.error = originalError
})

// Global test timeout
jest.setTimeout(10000)

// Mock timers
jest.useFakeTimers()

afterEach(() => {
  jest.clearAllTimers()
})
