'use strict';

const WechatPayHelper = require('./lib/WechatPayHelper.js');

/**
 * WechatPayHelper クラスをエクスポートします。
 * * 使用例:
 * const MERCHANT_PAY_KEY = 'YOUR_MERCHANT_PAY_KEY_FROM_CONFIG';
 * const helper = new WechatPayHelper(MERCHANT_PAY_KEY);
 * * @module wechat-pay-helper-core
 */
module.exports = WechatPayHelper;