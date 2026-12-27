'use client';
import { useEffect, useState } from 'react';

export function ShareLink({ code, message }: { code: string; message: string }) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setLink(`${window.location.origin}/challenge/join/${code}`);
    setCanShare(typeof navigator.share === 'function');
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* the link is on screen to copy by hand */ }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="panel select-all break-all font-bold">{link}</div>
      {canShare && <button className="btn" onClick={() => { navigator.share({ text: message, url: link }).catch(() => {}); }}>Send invite</button>}
      <button className={canShare ? 'btn-plain border-2 border-ink' : 'btn'} onClick={copy}>{copied ? 'Link copied' : 'Copy invite link'}</button>
    </div>
  );
}
