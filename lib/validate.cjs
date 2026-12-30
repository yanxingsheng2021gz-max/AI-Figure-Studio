'use strict'
module.exports = async function validate(bytes) {
  const validator = require('gltf-validator')
  const result = await validator.validateBytes(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), {
    maxIssues:1000,
    externalResourceFunction: async () => { throw new Error('External resources disabled') }
  })
  const {numErrors, numWarnings, numInfos, numHints, truncated, messages} = result.issues
  const codes = {}
  for (const m of messages) codes[m.code] = (codes[m.code] || 0)+1
  return {version:result.validatorVersion,numErrors,numWarnings,numInfos,numHints,truncated,codes,
    examples:messages.filter(m=>m.severity <= 1).slice(0,6)}
}
