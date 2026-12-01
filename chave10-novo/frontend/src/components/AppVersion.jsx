export default function AppVersion() {
  const version = __APP_VERSION__;
  const commit = __COMMIT_SHA__.substring(0, 7);
  const buildTime = new Date(__BUILD_TIME__);
  const buildDate = buildTime.toLocaleDateString('pt-BR', { 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric' 
  });
  const buildHour = buildTime.toLocaleTimeString('pt-BR', { 
    hour: '2-digit', 
    minute: '2-digit' 
  });

  return (
    <div style={{
      position: 'fixed',
      bottom: 8,
      right: 8,
      fontSize: 10,
      color: 'var(--gray-400)',
      background: 'rgba(255,255,255,0.9)',
      padding: '4px 8px',
      borderRadius: 4,
      border: '1px solid var(--gray-200)',
      zIndex: 9999,
      pointerEvents: 'none',
      fontFamily: 'monospace',
      lineHeight: 1.4
    }}>
      v{version} · {commit} · {buildDate} {buildHour}
    </div>
  );
}
