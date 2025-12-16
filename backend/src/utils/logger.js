
const LOG_PREFIX = '[mgnrega-backend]';

function time() {
    return new Date().toISOString();
}

module.exports = {
    info: (...a) => console.log('[INFO]', new Date().toISOString(), ...a),
    warn: (...a) => console.warn('[WARN]', new Date().toISOString(), ...a),
    error: (...a) => console.error('[ERROR]', new Date().toISOString(), ...a)
};
