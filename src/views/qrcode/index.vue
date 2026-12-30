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
      <label for="dataInfo">data:</label>
      <input id="dataInfo" v-model="data" type="text" name="dataInfo" placeholder="输入要编码的内容" required />
      <button class="btn btn-info" type="submit">
        <i class="ace-fa fa-check bigger-110">&#xf00c;</i>
        generate
      </button>
    </form>

    <p v-if="error" class="qr-error">{{ error }}</p>

    <div id="qrCodeContainer">
      <img v-if="qrCode" :src="qrCode" alt="qrcode" />
    </div>
    <div id="barCodeContainer">
      <!-- 条码原始尺寸 500x75，窄窗口下会溢出，改成按宽度自适应、保持比例 -->
      <img v-if="barCode" :src="barCode" alt="barcode" />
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
      margin: 0 8px 14px;
      font-size: 20px;
      font-weight: 400;
      line-height: 24px;
      color: #2679b5;
    }

    /* 冒号后面的间距交给 flex gap：label 里写普通空格会被 HTML 折叠掉，写不出来 */
    #dataForm {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0;

      label {
        flex: 0 0 auto;
        margin: 0;
        font-size: 14px;
        font-weight: 400;
        line-height: 34px;
        color: #393939;
        white-space: nowrap;
      }

      #dataInfo {
        box-sizing: border-box;
        flex: 0 1 320px;
        min-width: 0;
        height: 34px;
        margin: 0;
        padding: 0 8px;
        border: 1px solid #d5d5d5;
        border-radius: 3px;
        font-size: 14px;
        line-height: 32px;
        color: #393939;
        outline: none;
        transition: border-color 0.15s, box-shadow 0.15s;

        &:focus {
          border-color: #6fb3e0;
          box-shadow: 0 0 0 2px rgb(111 179 224 / 18%);
        }
      }

      /* 按钮不再用「4px 边框当底色」的旧技巧，否则高度和输入框对不齐 */
      .btn {
        box-sizing: border-box;
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 4px;
        height: 34px;
        margin: 0;
        padding: 0 12px;
        border: 1px solid #6fb3e0;
        border-radius: 3px;
        background-color: #6fb3e0;
        font-size: 14px;
        color: #fff;
        cursor: pointer;

        &:hover {
          border-color: #4f99c6;
          background-color: #4f99c6;
        }

        .fa-check {
          margin: 0;
          font-size: 14px;
        }
      }
    }

    .qr-error {
      margin: 10px 0 0;
      font-size: 13px;
      color: #dd5a43;
    }

    /* 结果图给白底 + 细边框，二维码始终需要一个浅色底才扫得出来 */
    #qrCodeContainer,
    #barCodeContainer {
      margin-top: 16px;

      &:empty {
        margin-top: 0;
      }

      img {
        box-sizing: border-box;
        display: block;
        max-width: 100%;
        padding: 8px;
        border: 1px solid #e2e8ea;
        border-radius: 4px;
        background: #fff;
      }
    }

    #barCodeContainer img {
      width: 100%;
      max-width: 500px;
      height: auto;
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

      /* 二维码/条码图保留白底（否则扫不出来），只把外框换成暗色变量 */
      #qrCodeContainer img,
      #barCodeContainer img {
        border-color: var(--ace-border);
      }
    }
  }
</style>
