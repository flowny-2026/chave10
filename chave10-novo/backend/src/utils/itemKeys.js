const { randomUUID } = require('crypto');

/**
 * Garante que todo item tenha item_key válido (UUID v4)
 * - Se item.item_key não existe ou é inválido, gera randomUUID()
 * - Se já é UUID válido, mantém a mesma chave
 * - Array vazio ou null retorna []
 * 
 * @param {array} itens - Array de itens de checklist
 * @param {boolean} forceNew - Se true, regenera todas as chaves (uso em POST /os ao copiar modelo)
 * @returns {array} Array de itens com item_keys válidos
 */
function ensureItemKeys(itens, forceNew = false) {
  if (!itens || !Array.isArray(itens)) {
    return [];
  }

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return itens.map(item => ({
    ...item,
    item_key: (forceNew || !item.item_key || !UUID_REGEX.test(item.item_key))
      ? randomUUID()
      : item.item_key
  }));
}

module.exports = { ensureItemKeys };
