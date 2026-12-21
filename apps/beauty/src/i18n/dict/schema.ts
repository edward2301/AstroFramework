/**
 * 字典函数字段描述符（结构，留代码）。
 *
 * JSON 里这些字段是命名占位模板；加载期由 format.ts 按描述符合成同签名函数，
 * 组件调用方式不变。unitKeys 用于 count===1 的单复数选择，仅当模板含 {unit} 时生效。
 */

export const FUNC_FIELDS = {
  'home.lead': { params: ['categories', 'models'] },
  'products.lead': { params: ['categories', 'models'] },
  'products.categoriesUnit': { params: ['count'] },
  'products.modelsUnit': { params: ['count'] },
  'products.resultCount': { params: ['count'], unitKeys: ['resultCountOne', 'resultCountOther'] },
  'products.showingCount': { params: ['shown', 'total'], source: 'showingCountTemplate' },
  'products.allShown': { params: ['total'], source: 'allShownTemplate' },
  'category.discontinuedNote': { params: ['count'], unitKeys: ['discontinuedNoteOne', 'discontinuedNoteOther'] },
  'category.paramsUnit': { params: ['count'] },
  'category.certificationsUnit': { params: ['count'], unitKeys: ['certificationsUnitOne', 'certificationsUnitOther'] },
  'conditions.valueUnit': { params: ['count'], unitKeys: ['valueUnitOne', 'valueUnitOther'] },
  'detail.date': { params: ['date'] },
  'detail.updated': { params: ['date'] },
  'quote.lead': { params: ['response'] },
  'quote.itemModelExample': { params: ['code'] },
} as const;

export const COMMON_FUNC_FIELDS = {
  'header.switchAria': { params: ['target'] },
} as const;
