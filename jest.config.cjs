const fs = require('fs');
const path = require('path');

const localTestingLibraryDom = path.join(__dirname, '.test_node_modules', 'node_modules', '@testing-library', 'dom');

module.exports = {
    roots: ['<rootDir>/src'],
    testEnvironment: 'jsdom',
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    moduleNameMapper: {
        ...(fs.existsSync(localTestingLibraryDom)
            ? { '^@testing-library/dom$': localTestingLibraryDom }
            : {}),
        '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
        '\\.(gif|ttf|eot|svg|png)$': '<rootDir>/src/__mocks__/fileMock.js',
        '^@/(.*)$': '<rootDir>/src/$1',
        '^@finanza/(.*)$': '<rootDir>/src/apps/finanza/$1',
        '^@magnus/(.*)$': '<rootDir>/src/apps/magnus/$1'
    },
    transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/jest.esbuild-transformer.cjs'
    },
    transformIgnorePatterns: ['/node_modules/'],
    testMatch: ['<rootDir>/src/__tests__/**/*.{spec,test}.{ts,tsx}'],
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node']
};
