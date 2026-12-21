/**
 * 站点配置适配层。
 *
 * 品牌与站点事实（name / shortName / titleSuffix / ogImage / icp）在 config/site.json，
 * 由本模块适配后导出 SITE。SEO 数值长度阈值已移除：搜索展示宽度是动态的，
 * 不在代码里硬编码区间；空值/重复/语言错配等质量规则在构建期校验脚本中。
 */
import site from '../../content/config/site.json' with { type: 'json' };

/** 品牌事实来自 JSON；import 路径与导出名保持不变，branding.ts / 校验脚本共用 */
export const SITE = site;

/**
 * 产品目录首屏显示与每次「加载更多」的型号数。
 * 只影响前端渐进显示，服务端仍渲染完整列表；改这一个值即可调整批大小。
 */
export const CATALOG_PAGE_SIZE = 10;
