'use strict';

const queryString = require('querystring');
const crypto = require('crypto');
const convert = require('xml-js');
const axios = require('axios'); 

class WechatPayHelper {

    /**
     * コンストラクタでマーチャントシークレットキーを注入します。
     * @param {string} payKey マーチャントシークレットキー
     * @param {object} [options] オプション
     */
    constructor(payKey, options = {}) {
        if (!payKey || typeof payKey !== 'string') {
            throw new Error('WechatPayHelper requires a valid payKey.');
        }
        this.payKey = payKey;
        // オプションのロガーを注入 
        this.logger = options.logger || console; 
    }

    /**
     * 乱数生成
     * @param {number} len 長さ
     * @returns {string} ランダム文字列
     */
    randomString(len = 32) {
        const $chars = 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678';
        const maxPos = $chars.length;
        let pwd = '';
        for (let i = 0; i < len; i++) {
            pwd += $chars.charAt(Math.floor(Math.random() * maxPos));
        }
        return pwd;
    }

    /**
     * サイン生成
     * @param {object} order 署名が必要なパラメーターオブジェクト
     * @returns {string} 大文字のMD5署名
     */
    getSign(order) {
        // パラメーターを名称の ASCII コードで昇順します 
        const sortedOrder = Object.keys(order).sort().reduce((accumulator, key) => {
            accumulator[key] = order[key];
            return accumulator;
        }, {});

        // URL のキーバリュー形式で文字列を構築します
        let stringOrder = queryString.stringify(sortedOrder, null, null, {
            encodeURIComponent: queryString.unescape
        });

        stringOrder = `${ stringOrder }&key=${ this.payKey }`;
        
        // MD5 ハッシュ演算をして大文字に変換します
        const sign = crypto.createHash('md5').update(stringOrder).digest('hex').toUpperCase();
        return sign;
    }

    /**
     * WeChat统一支払い注文インターフェース
     * @param {object} payParams WeChatPay インターフェースへのパラメーター
     * @returns {Promise<[Error, object]>} [エラー, WeChatPayの応答オブジェクト]
     */
    async unifiedorder(payParams) {
        try {
            // nonce_str と sign を追加
            const paramsWithNonce = { ...payParams, nonce_str: this.randomString() };
            const sign = this.getSign(paramsWithNonce);
            
            const xmlOrder = convert.js2xml({
                xml: {
                    ...paramsWithNonce,
                    sign
                }
            }, {
                compact: true
            });

            const unifiedOrderApi = 'https://api.mch.weixin.qq.com/pay/unifiedorder';
            const wxPayResponse = await axios.post(unifiedOrderApi, xmlOrder);

            // XML 応答を JS オブジェクトに変換
            const _prepay = convert.xml2js(wxPayResponse.data, {
                compact: true,
                cdataKey: 'value',
                textKey: 'value'
            }).xml;

            // ネストされた構造をフラット化 
            const prepay = Object.keys(_prepay).reduce((accumulator, key) => {
                accumulator[key] = _prepay[key].value;
                return accumulator;
            }, {});

            return [null, prepay];

        } catch (error) {
            return [error, null];
        }
    }

    /**
     * フロントエンドで WeChat JS API をコールするためのパラメーターを構築
     * @param {object} prepay 統一決済応答データ
     * @param {string} appId アプリ ID
     * @param {string} [host] リダイレクト URL のホスト名（H5 決済用）
     * @returns {object} フロントエンドのパラメーター
     */
    getFrontendPaymentParams(prepay, appId, host) {
        let wxJSApiParams = {
            appId,
            timeStamp: Math.floor(new Date().getTime() / 1000) + '', // タイムスタンプは秒単位
            nonceStr: this.randomString(),
            package: `prepay_id=${ prepay.prepay_id }`,
            signType: 'MD5'
        }; 

        // パラメーターの署名
        const paySign = this.getSign(wxJSApiParams);

        if (prepay.trade_type === 'NATIVE' && prepay.code_url) {
            wxJSApiParams.code_url = prepay.code_url;
        }

        // H5 決済の mweb_url の処理
        if (prepay.trade_type === 'MWEB' && prepay.mweb_url) {
            if (host) {
                // リダイレクト URL を追加 
                const redirect_url = encodeURIComponent(`https://${host}/single?refresh=1`);
                wxJSApiParams.mweb_url = `${prepay.mweb_url}&redirect_url=${redirect_url}`;
            } else {
                 wxJSApiParams.mweb_url = prepay.mweb_url;
            }
        }

        return {
            ...wxJSApiParams,
            paySign
        };
    }

    /**
     * 微信支付通知コールバックの XML データをパース
     * @param {import('http').IncomingMessage} req Node.js の HTTP リクエストオブジェクト 
     * @returns {Promise<object>} パースされた支払い通知オブジェクト
     */
    async payNotifyCallBack(req) {
        return new Promise((resolve, reject) => {
            let data = '';
            req.setEncoding('utf8');
            try {
                req.on('data', function (chunk) {
                    data += chunk;
                });
                req.on('end', function () {
                    if (!data) return reject(new Error('Received empty body or no data.'));
                    
                    // XML を JS オブジェクトに変換
                    const _payment = convert.xml2js(data, {
                        compact: true,
                        cdataKey: 'value',
                        textKey: 'value'
                    }).xml;
                    
                    // ネストされた構造をフラット化
                    const payment = Object.keys(_payment).reduce((accumulator, key) => {
                        accumulator[key] = _payment[key].value;
                        return accumulator;
                    }, {});

                    // 署名検証
                    const notifySign = payment.sign;
                    delete payment['sign'];
                    const selfSign = this.getSign(notify);
                    if(notifySign === selfSign){
                        resolve(payment);
                    }else{
                        reject(new Error('WeChat notify signature verification failed.'));
                    }
                    
                });
            } catch (error) {
                reject(error);
            }
        });
    }
}

module.exports = WechatPayHelper;