type State = 'CLOSED' | 'OPEN' | 'HALF_OPEN'

interface BreakerOptions {
  failureThreshold: number // failures before opening
  resetTimeoutMs:   number // how long to stay OPEN before trying again
}

class CircuitBreaker {
  private state: State = 'CLOSED'
  private failureCount = 0
  private nextAttempt = Date.now()

  constructor(private options: BreakerOptions) {}

  // Can a request go through right now?
  canRequest(): boolean {
    if (this.state === 'CLOSED') return true

    if (this.state === 'OPEN') {
      // Has enough time passed to try again?
      if (Date.now() >= this.nextAttempt) {
        this.state = 'HALF_OPEN'
        return true
      }
      return false // still cooling down — fail fast
    }

    // HALF_OPEN — allow exactly one test request
    return true
  }

  // Call this after a successful upstream request
  onSuccess() {
    this.failureCount = 0
    this.state = 'CLOSED'
  }

  // Call this after a failed upstream request
  onFailure() {
    this.failureCount++

    if (
      this.state === 'HALF_OPEN' ||
      this.failureCount >= this.options.failureThreshold
    ) {
      this.state = 'OPEN'
      this.nextAttempt = Date.now() + this.options.resetTimeoutMs
    }
  }

  getState(): State {
    return this.state
  }
}

// Singleton — one breaker shared across all requests to FastAPI
// Same hot-reload pattern as the db pool in step 2
declare global {
  var _circuitBreaker: CircuitBreaker | undefined
}

export const breaker =
  globalThis._circuitBreaker ??
  new CircuitBreaker({
    failureThreshold: 3,      // open after 3 consecutive failures
    resetTimeoutMs:   10000,  // wait 10s before testing again
  })

if (process.env.NODE_ENV === 'development') {
  globalThis._circuitBreaker = breaker
}