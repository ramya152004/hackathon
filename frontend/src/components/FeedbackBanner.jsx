export default function FeedbackBanner({ msg }) {
  if (!msg) return null;
  const isSuccess = msg.startsWith('✅');
  const isError = msg.startsWith('❌');
  const type = isSuccess ? 'success' : isError ? 'error' : 'info';
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  return (
    <div className={`feedback-banner ${type}`} role="alert">
      <span>{icons[type]}</span>
      <span>{msg.replace(/^[✅❌]\s*/, '')}</span>
    </div>
  );
}
