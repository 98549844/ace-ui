<template>
  <!-- 旧页 ace/modules/functions/echart.html：page-header + 1500x600 的 #echart，
       数据来自 /rest/echart/get，图表配置照抄旧页 option -->
  <div class="functions-page">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">E-Chart</a>
      </h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <div ref="chartRef" id="echart" class="echart-box"></div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { onBeforeUnmount, onMounted, ref } from 'vue';
  import * as echarts from 'echarts';
  import type { ECharts, EChartsOption } from 'echarts';
  import { getEChartData } from '@/api/functions';

  defineOptions({ name: 'FunctionsEChart' });

  const chartRef = ref<HTMLDivElement | null>(null);
  let chart: ECharts | null = null;

  /**
   * 旧页 perfTooltipFormat 返回写死的表格 HTML（不读 params），
   * 这里原样保留，包含表头深蓝 #203864 与数据行 #767171 的配色。
   */
  function perfTooltipFormat(): string {
    return `<table style="border: 3px solid black; border-collapse: collapse;">
              <tr style="background-color: #203864; color: white;">
                <th style="border: 1px solid black; text-align: center;">&nbsp;Total GMT pcs&nbsp;</th>
                <th style="border: 1px solid black; text-align: center;">&nbsp;Ready&nbsp;</th>
                <th style="border: 1px solid black; text-align: center;">&nbsp;%&nbsp;</th>
                <th style="border: 1px solid black; text-align: center;">&nbsp;Pending&nbsp;</th>
                <th style="border: 1px solid black; text-align: center;">&nbsp;%&nbsp;</th>
              </tr>
              <tr style="background-color: #767171; color: white;">
                <td style="border: 1px solid black; text-align: center;">93,956</td>
                <td style="border: 1px solid black; text-align: center;">93,456</td>
                <td style="border: 1px solid black; text-align: center;">99%</td>
                <td style="border: 1px solid black; text-align: center;">500</td>
                <td style="border: 1px solid black; text-align: center;">1%</td>
              </tr>
            </table>`;
  }

  async function renderChart(): Promise<void> {
    const rows = await getEChartData();

    const months: string[] = [];
    const typeArray: string[] = [];
    const dataCRDBar: number[] = [];
    const dataPSDDBar: number[] = [];

    for (const row of rows) {
      if (months.indexOf(row.month) === -1) months.push(row.month);
      const rate = Number((row.arrived_garment_pcs_rate * 100).toFixed(5));
      if (row.type === 'CRD') {
        dataCRDBar.push(rate);
      } else {
        dataPSDDBar.push(rate);
      }
      typeArray.push(row.type);
    }

    const types = Array.from(new Set(typeArray));

    // 旧页在 setOption 前执行了 console.log(months.sort())，sort 原地排序了 months：
    // x 轴月份按字母序，而 series 数据仍是接口返回顺序，这里保持一致（旧页原样）。
    months.sort();

    if (!chartRef.value) return;
    chart = echarts.init(chartRef.value);

    const option: EChartsOption = {
      // 旧页 echarts 5 默认色板，v6 默认调色板有调整，这里显式钉住
      color: ['#5470c6', '#91cc75'],
      title: {
        text: 'Ace Application',
        left: 0,
        textStyle: {
          fontSize: 18,
          fontWeight: 'bold',
          color: '#333',
        },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#787878',
        borderColor: '#898989',
        textStyle: {
          color: '#fff',
        },
        padding: [1, 2],
        formatter: perfTooltipFormat,
        axisPointer: {
          type: 'shadow',
        },
      },
      legend: {},
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        containLabel: true,
      },
      yAxis: {
        type: 'value',
        boundaryGap: [0, 0.01],
      },
      xAxis: {
        type: 'category',
        data: months,
      },
      series: [
        {
          name: types[1],
          type: 'bar',
          data: dataCRDBar,
        },
        {
          name: types[0],
          type: 'bar',
          data: dataPSDDBar,
        },
      ],
    };

    chart.setOption(option);
  }

  onMounted(() => {
    void renderChart().catch((error: unknown) => {
      console.error('[functions] echart render failed:', error);
    });
  });

  onBeforeUnmount(() => {
    chart?.dispose();
    chart = null;
  });
</script>

<style lang="less" scoped>
  @import url('./functions.less');

  .functions-page {
    .row {
      margin: 0 -12px;
    }

    .col-xs-12 {
      padding: 0 12px;
    }
  }
</style>
