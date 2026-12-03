"use client";

import { useState, type FormEvent } from 'react';

export function GuestRecovery({ hasProfile, hasCode, busy, issue, recover }: {
  hasProfile: boolean;
  hasCode: boolean;
  busy: boolean;
  issue: () => Promise<string>;
  recover: (code: string) => Promise<void>;
}) {
  const [input, setInput] = useState('');
  const [issued, setIssued] = useState('');
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    setPending(true);
    setError('');
    try {
      if (hasProfile) {
        setIssued(await issue());
        setCopied(false);
      } else await recover(input);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '잠시 후 다시 시도해 주세요.');
    } finally {
      setPending(false);
    }
  }

  return <section className="guest-recovery" aria-label="프로필 복구">
    {hasProfile ? <>
      <p className="fine-print">
        {hasCode ? '복구 코드가 발급되어 있어요. 재발급하면 이전 코드의 사용이 끝납니다.' : '복구 코드를 발급하면 다른 브라우저에서도 닉네임과 기록을 이어서 사용할 수 있어요.'}
      </p>
      {!issued && <button type="button" className="button outline full" disabled={busy || pending} onClick={() => void submit()}>
        {hasCode ? '복구 코드 재발급' : '복구 코드 발급'}
      </button>}
      {issued && <div role="status" className="guest-recovery-issued">
        <code>{issued}</code>
        <p className="fine-print">지금 보이는 코드를 안전한 곳에 보관해 주세요. 코드를 아는 사람은 이 계정에 접속할 수 있어요.</p>
        <button type="button" className="button outline full" onClick={async () => {
          try { await navigator.clipboard.writeText(issued); setCopied(true); }
          catch { setError('표시된 코드를 선택해 복사해 주세요.'); }
        }}>{copied ? '복사 완료' : '복구 코드 복사'}</button>
      </div>}
    </> : <form onSubmit={submit}>
      <label className="input-label" htmlFor="guest-recovery-code">기존 프로필 복구 코드</label>
      <input id="guest-recovery-code" className="wide-input" type="password" autoComplete="off"
        value={input} maxLength={80} onChange={event => setInput(event.target.value)} required />
      <button type="submit" className="button outline full" disabled={busy || pending || !input.trim()}>복구 코드로 접속</button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
