const esbuild = require('esbuild');
const babel = require('@babel/core');
const jestHoist = require('babel-plugin-jest-hoist');
const path = require('path');

module.exports = {
    process(sourceText, sourcePath) {
        const ext = path.extname(sourcePath).toLowerCase();
        const loader = ext === '.tsx' ? 'tsx'
            : ext === '.ts' ? 'ts'
                : ext === '.jsx' ? 'jsx'
                    : 'js';

        const transformed = esbuild.transformSync(sourceText, {
            loader,
            format: 'cjs',
            target: 'es2022',
            jsx: 'automatic',
            sourcemap: 'inline',
            sourcefile: sourcePath
        });

        let code = transformed.code;

        // Apply official Jest mock hoisting only on files calling jest.* mock APIs
        if (/\bjest\.(mock|unmock|enableAutomock|disableAutomock|deepUnmock)\s*\(/.test(sourceText)) {
            code = code.replace(/\bimport_jsx_runtime\b/g, 'mock_jsx_runtime');
            const hoisted = babel.transformSync(code, {
                filename: sourcePath,
                babelrc: false,
                configFile: false,
                plugins: [jestHoist]
            });
            if (hoisted?.code) {
                code = `const mock_jsx_runtime = require('react/jsx-runtime');\n${hoisted.code.replace(/var\s+mock_jsx_runtime\s*=\s*require\([^)]+\);?/g, '')}`;
            }
        }

        return { code };
    }
};
