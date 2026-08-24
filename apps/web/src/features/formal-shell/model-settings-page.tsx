'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import styles from './model-settings-page.module.css';
import {
  deleteSessionModel,
  readSessionModel,
  saveSessionModel,
  testSessionModel,
} from './model-settings-client';

export function ModelSettingsPage({ identity }: { identity: 'guest' | 'account' }) {
  const router = useRouter();
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasConfig, setHasConfig] = useState(false);
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState<'loading' | 'testing' | 'saving' | 'deleting' | ''>('loading');

  useEffect(() => {
    const controller = new AbortController();
    void readSessionModel(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setStatus(result.message);
        setBusy('');
        return;
      }
      if (result.value) {
        setHasConfig(true);
        setLabel(result.value.label);
        setBaseUrl(result.value.baseUrl);
        setModel(result.value.model);
        setHasStoredKey(result.value.hasApiKey);
      }
      setBusy('');
    });
    return () => controller.abort();
  }, []);

  function payload() {
    return {
      label,
      baseUrl,
      model,
      ...(apiKey.trim() ? { apiKey } : {}),
    };
  }

  async function test() {
    setBusy('testing');
    setStatus('正在测试连接…');
    const result = await testSessionModel(payload());
    setBusy('');
    setStatus(result.ok ? '连接测试成功。' : result.message);
  }

  async function save() {
    setBusy('saving');
    setStatus('正在保存当前会话配置…');
    const result = await saveSessionModel(payload());
    if (!result.ok) {
      setBusy('');
      setStatus(result.message);
      return;
    }
    setBaseUrl(result.value.baseUrl);
    setHasConfig(true);
    setHasStoredKey(result.value.hasApiKey);
    setApiKey('');
    setStatus('已保存，正在返回聊天…');
    router.push(`/chat?identity=${identity}`);
  }

  async function remove() {
    setBusy('deleting');
    const result = await deleteSessionModel();
    setBusy('');
    if (!result.ok) {
      setStatus(result.message);
      return;
    }
    setLabel('');
    setBaseUrl('');
    setModel('');
    setApiKey('');
    setHasConfig(false);
    setHasStoredKey(false);
    setStatus('当前会话模型已删除。');
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>MODEL CONTROL / SESSION ONLY</p>
          <h1>配置自定义模型</h1>
          <p>接入任意 OpenAI Chat Completions 兼容接口，保存后无需重启即可在聊天页切换。</p>
        </div>
        <Button asChild className={styles.back} variant="outline">
          <Link href={`/chat?identity=${identity}`}>返回聊天 ↗</Link>
        </Button>
      </header>

      <section className={styles.panel} aria-labelledby="model-form-title">
        <h2 id="model-form-title">连接参数</h2>
        <p className={styles.note}>API Key 只保存在当前 Node 进程内存，服务重启、删除或 8 小时后失效；本地模型可以留空。</p>
        <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label htmlFor="model-label">模型名称</label>
            <Input id="model-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="例如：本地 Qwen" maxLength={80} required />
          <label htmlFor="model-base-url">接口地址</label>
          <Input id="model-base-url" type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://example.com/v1/chat/completions" required />
          <label htmlFor="model-id">模型标识</label>
          <Input id="model-id" value={model} onChange={(event) => setModel(event.target.value)} placeholder="例如：qwen-plus" maxLength={200} required />
          <label htmlFor="model-api-key">API Key（可选）</label>
          <div className={styles.keyRow}>
            <Input id="model-api-key" type={showKey ? 'text' : 'password'} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={hasStoredKey ? '已配置密钥，留空则保留' : '本地模型可留空'} autoComplete="off" />
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowKey((value) => !value)} aria-pressed={showKey}>{showKey ? '隐藏' : '显示'}</Button>
          </div>
          <div className={styles.actions}>
            <Button type="button" variant="outline" onClick={() => void test()} disabled={busy !== ''}>测试连接</Button>
            <Button type="submit" variant="primary" disabled={busy !== ''}>保存并使用</Button>
            <Button type="button" variant="danger" onClick={() => void remove()} disabled={busy !== '' || !hasConfig}>删除配置</Button>
          </div>
          <p className={styles.status} role="status" aria-live="polite">{busy === 'loading' ? '正在读取当前会话配置…' : status}</p>
        </form>
      </section>
    </main>
  );
}
