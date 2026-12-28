<template>
  <!-- 旧页 ace/modules/qrcode/index.html：一个输入框 + generate 按钮，提交后把
       /rest/qrcode/generateQR.html 与 /rest/barcode/generateBarcode.html 返回的 base64 直接当 img src -->
  <div class="ace-qrcode">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">QR Code Generator</a>
      </h1>
    </div>

    <h1>QR generator</h1>

    <form id="dataForm" @submit.prevent="generate">
      <label for="dataInfo">data: </label>
      <input id="dataInfo" v-model="data" type="text" name="dataInfo" required />
      <button class="btn btn-info" type="submit">
        <i class="ace-fa fa-check bigger-110">&#xf00c;</i>
        generate
      </button>
    </form>

    <div id="qrCodeContainer">
      <img v-if="qrCode" :src="qrCode" alt="qrcode" />
    </div>
    <div id="barCodeContainer">
      <!-- 旧页给条码写死内联样式，宽 500 会溢出容器，这里保持一致 -->
      <img v-if="barCode" :src="barCode" alt="barcode" style="width: 500px; height: 75px" />
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';

  defineOptions({ name: 'QrCodePage' });

  const data = ref('');
  const qrCode = ref('');
  const barCode = ref('');
  const error = ref('');

  /**
   * 旧页用原生 fetch 拼 url，两个接口都返回纯文本 base64（不是 RespResult），
   * 走 alova 会被统一的 code 拦截器挡下来，这里沿用 fetch。
   */
  async function fetchBase64(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
    return (await response.text()).trim();
  }

  async function generate() {
    const value = data.value;
    if (!value) return;
    error.value = '';
    const query = encodeURIComponent(value);
    try {
      const [qr, bar] = await Promise.all([
        fetchBase64(`/rest/qrcode/generateQR.html?data=${query}`),
        fetchBase64(`/rest/barcode/generateBarcode.html?data=${query}`),
      ]);
      qrCode.value = `data:image/png;base64,${qr}`;
      barCode.value = `data:image/png;base64,${bar}`;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    }
  }
</script>

<style lang="less" scoped>
  /* 数值取自旧页 http://localhost:8088/ace/qrcode.html 的 computed style */
  .ace-qrcode {
    .page-header {
      margin-bottom: 12px;
      padding-bottom: 16px;
      border-bottom: 1px dotted #e2e2e2;

      h1 {
        margin: 0 8px;
        font-size: 24px;
        font-weight: 100;
        line-height: 26.4px;
        color: #2679b5;

        a {
          font-size: 24px;
          font-weight: 100;
          color: #337ab7;
          text-decoration: none;
        }
      }
    }

    /* 正文里的 h1 与页头同字号同色，旧页就是 <h1>QR generator</h1> */
    > h1 {
      margin: 0 8px;
      font-size: 24px;
      font-weight: 100;
      line-height: 26.4px;
      color: #2679b5;
    }

    #dataForm {
      margin: 0;

      label {
        display: inline-block;
        margin-bottom: 5px;
        font-size: 14px;
        font-weight: 400;
        line-height: 21px;
        color: #393939;
      }

      #dataInfo {
        box-sizing: border-box;
        display: inline-block;
        width: 175px;
        height: 34px;
        margin: 0;
        padding: 5px 4px 6px;
        border: 1px solid #d5d5d5;
        border-radius: 0;
        font-size: 14px;
        line-height: 21px;
        color: #858585;
        vertical-align: middle;
      }

      .btn {
        box-sizing: border-box;
        display: inline-block;
        height: 32px;
        margin: 0 0 0 6px;
        padding: 0 10px;
        border: 4px solid #6fb3e0;
        border-radius: 0;
        background-color: #6fb3e0;
        font-size: 14px;
        line-height: 24px;
        color: #fff;
        vertical-align: middle;
        cursor: pointer;

        &:hover {
          border-color: #4f99c6;
          background-color: #4f99c6;
        }

        .fa-check {
          margin-right: 4px;
          font-size: 15.4px;
        }
      }
    }

    #qrCodeContainer,
    #barCodeContainer {
      display: block;
    }

    #qrCodeContainer img {
      display: inline;
    }

    #barCodeContainer img {
      display: inline;
    }

    /* 暗色: 分割线与表单文字原本是 light 配色 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);
      }

      #dataForm {
        label {
          color: var(--ace-text);
        }

        #dataInfo {
          border-color: var(--ace-border);

          /* 原生 input 的底色是 UA 默认白, 必须显式清掉 */
          background: transparent;
          color: var(--ace-text);
        }
      }
    }
  }
</style>
