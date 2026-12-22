// The numeric suffixes are stable save IDs, independent of display order or names.
import { cars, circuits } from './data.js'
export const productID = (kind, id) => 'com.oanarinaldi.afterlight.' + kind + '.' + id
export const products = [
  ...circuits.filter(c => c.id !== 0).map(c => ({ kind: 'track', ...c })),
  ...cars.filter(c => !c.trial).map(c => ({ kind: 'tune', ...c }))
].map(({ kind, id, name }) => ({ kind, id, name, sku: productID(kind, id) }))
export const known = new Set(products.map(p => p.sku))
