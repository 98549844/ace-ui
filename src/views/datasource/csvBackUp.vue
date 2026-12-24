<template>
  <div class="ace-datasource">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">Csv BackUp</a>
      </h1>
    </div>

    <div class="form-horizontal">
      <div class="form-group">
        <label class="control-label">URL:</label>
        <div class="field">
          <input v-model="form.url" type="text" class="form-control" />
        </div>
      </div>
      <div class="form-group">
        <label class="control-label">Username:</label>
        <div class="field">
          <input v-model="form.username" type="text" class="form-control" />
        </div>
      </div>
      <div class="form-group">
        <label class="control-label">Password:</label>
        <div class="field">
          <input v-model="form.password" type="text" class="form-control" />
        </div>
      </div>
      <div class="form-group">
        <label class="control-label">Sql:</label>
        <div class="field">
          <textarea v-model="form.sql" class="form-control sql-input"></textarea>
        </div>
      </div>
    </div>

    <button class="btn btn-lg btn-success" :disabled="generating" @click="generate">
      <i class="ace-fa">&#xf00c;</i>
      generate csv backup
    </button>

    <table class="table table-bordered table-hover csv-table">
      <thead>
        <tr>
          <th><i class="ace-fa">&#xf073;</i> Create Date</th>
          <th><i class="ace-fa">&#xf0ed;</i> Download</th>
          <th><i class="ace-fa">&#xf0c1;</i> url</th>
          <th><i class="ace-fa">&#xf007;</i> username</th>
          <th><i class="ace-fa">&#xf023;</i> password</th>
          <th><i class="ace-fa">&#xf1f8;</i> delete</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ row.createdDate }}</td>
          <td>
            <a :href="downloadUrl(row)">{{ row.location }}</a>
          </td>
          <td>{{ row.url }}</td>
          <td>{{ row.username }}</td>
          <td>{{ row.password }}</td>
          <td>
            <div class="btn-group">
              <button class="btn btn-xs btn-danger" @click="confirmDelete(row)">
                <i class="ace-fa">&#xf014;</i>
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <!-- 旧页 showLoading(): artDialog 里只放一个 ajax-loader gif -->
    <Teleport to="body">
      <div v-if="generating" class="ace-ds-loading-mask">
        <div class="ace-ds-loading">
          <img src="/assets/images/ajax-loaders/ajax-loader-8.gif" alt="Loading..." />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script lang="ts" setup>
  import { onMounted, reactive, ref } from 'vue';
  import { createCsv, deleteCsv, getCsvList } from '@/api/datasource';
  import type { CsvBackupRow } from '@/api/datasource';
  import { openAlert, openConfirm } from './dialog';
  import './datasource.less';

  const form = reactive({
    url: 'jdbc:mysql://localhost:3388/ace',
    username: 'root',
    password: 'root',
    sql: '',
  });

  const rows = ref<CsvBackupRow[]>([]);
  const generating = ref(false);

  /** 下载链接带不了 header, 按项目约定用 ?token= 过 sa-token */
  function tokenQuery() {
    const raw = localStorage.getItem('ACCESS-TOKEN') || sessionStorage.getItem('ACCESS-TOKEN');
    if (!raw) {
      return '';
    }
    try {
      const parsed = JSON.parse(raw);
      const token = typeof parsed === 'string' ? parsed : parsed?.value;
      return token ? `?token=${encodeURIComponent(token)}` : '';
    } catch {
      return '';
    }
  }

  function downloadUrl(row: CsvBackupRow) {
    return `/api/datasource/csv/download/${row.id}${tokenQuery()}`;
  }

  async function loadList() {
    try {
      rows.value = await getCsvList();
    } catch {
      rows.value = [];
    }
  }

  async function generate() {
    if (!form.sql || !form.sql.trim()) {
      openAlert('Exception', 'Exception: sql 不能为空');
      return;
    }
    generating.value = true;
    try {
      const row: any = await createCsv({ ...form });
      const created: CsvBackupRow = {
        id: row.id,
        fileName: row.fileName,
        location: row.location,
        size: row.size,
        createdDate: row.createdDate,
        url: row.url,
        username: row.username,
        password: row.password,
      };
      rows.value = [created, ...rows.value];
    } catch (e: any) {
      openAlert('Exception', 'Exception: ' + (e?.message || '未知错误'));
    } finally {
      generating.value = false;
    }
  }

  function confirmDelete(row: CsvBackupRow) {
    openConfirm('Delete csv backup', 'Confirm to delete csv backup file !', () => doDelete(row));
  }

  async function doDelete(row: CsvBackupRow) {
    try {
      const ok = await deleteCsv(row.fileName);
      if (ok) {
        rows.value = rows.value.filter((item) => item.id !== row.id);
      } else {
        openAlert('Exception', 'Exception: delete csv fail');
      }
    } catch (e: any) {
      openAlert('Exception', 'Exception: ' + (e?.message || '删除失败'));
    }
  }

  onMounted(loadList);
</script>
