// In-memory SecureStore for tests (variable must be prefixed "mock" for jest.mock hoisting).
const mockStore = new Map()
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItemAsync: jest.fn(async (k, v) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k) => void mockStore.delete(k)),
}))
beforeEach(() => mockStore.clear())

// jest.resolver.js picks Reanimated's JS implementation; this adds its matchers (toHaveAnimatedStyle).
require('react-native-reanimated').setUpTests()
