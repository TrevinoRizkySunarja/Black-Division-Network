// Jest takes one resolver. Chain the two we need: Reanimated's (picks its JS implementation instead of the
// native one) on top of React Native's own (allows react-native subpaths to be mocked).
const reactNative = require('@react-native/jest-preset/jest/resolver')
const reanimated = require('react-native-reanimated/jest/resolver')

module.exports = (request, options) =>
  reanimated(request, { ...options, defaultResolver: (path, opts) => reactNative(path, { ...opts, defaultResolver: options.defaultResolver }) })
