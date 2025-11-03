# README
WeChatPayの統一決済、通知検証などのコアロジックを、特定のフレームワークに依存せず、独立して実行できる軽量な Node.js ユーティリティライブラリです。初期化の際に、マーチャントシークレットキーを注入する必要があります。

１.　unifiedorder(payParams)　決済を開始するために、WeChatPayのサーバーに注文情報を登録する統一下単インターフェースの呼び出し

２.　getFrontendPaymentParams(prepay, appId, host)　JSAPI, H5, APP 決済用のフロントエンドパラメータを生成します。

３.　payNotifyCallBack(req)　決済通知リクエストの XML をパースし、署名を検証します。
