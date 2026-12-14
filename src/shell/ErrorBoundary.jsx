import React from 'react';
import { themedAsset } from '../account/theme';
import { CLIENT_VERSION } from '../api/config';

// Plain text, so a tester can copy it into a bug report as is.
function describe(error, componentStack) {
  return [
    `${error?.name || 'Error'}: ${error?.message || String(error)}`,
    `Client ${CLIENT_VERSION} at ${window.location.pathname}`,
    navigator.userAgent,
    '',
    error?.stack || '(no stack)',
    '',
    `Component stack:${componentStack || ' (none)'}`,
  ].join('\n');
}

// Without this, a render-time exception anywhere in the tree blanks the whole page.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, details: '', copied: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info?.componentStack);
    this.setState({ details: describe(error, info?.componentStack) });
  }

  handleCopy = () => {
    navigator.clipboard?.writeText(this.state.details)
      .then(() => this.setState({ copied: true }))
      .catch(() => {});
  };

  handleReload = () => {
    this.setState({ hasError: false, details: '', copied: false });
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.25rem',
          padding: 'max(2rem, env(safe-area-inset-top)) max(2rem, env(safe-area-inset-right)) max(2rem, env(safe-area-inset-bottom)) max(2rem, env(safe-area-inset-left))',
          textAlign: 'center',
          background: '#1a0005',
          color: '#ffe5ea',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <img
          src={themedAsset('lumi_nobackground')}
          alt=""
          width="140"
          height="151"
          style={{ maxWidth: '40vw', height: 'auto', opacity: 0.9 }}
        />
        <h1 style={{ fontSize: '1.5rem', color: '#ff4066', margin: 0 }}>
          A shadow fell across the corridor
        </h1>
        <p style={{ maxWidth: '34rem', opacity: 0.8, margin: 0 }}>
          Something went wrong while rendering this page. The Haven is still
          standing. Try returning to the entrance.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            border: '1px solid #8f071d',
            background: '#38020c',
            color: '#ffe5ea',
            padding: '0.6rem 1.4rem',
            borderRadius: '0.5rem',
            cursor: 'pointer',
            fontSize: '1rem',
          }}
        >
          Return to the Haven
        </button>
        {this.state.details && (
          <details style={{ width: '100%', maxWidth: '40rem', textAlign: 'left', fontSize: '0.8rem' }}>
            <summary style={{ cursor: 'pointer', opacity: 0.7, textAlign: 'center' }}>Details</summary>
            <pre
              style={{
                margin: '0.75rem 0',
                padding: '0.75rem',
                maxHeight: '40vh',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                userSelect: 'text',
                WebkitUserSelect: 'text',
                background: '#0d0003',
                border: '1px solid #38020c',
                borderRadius: '0.5rem',
                color: '#ffaebe',
              }}
            >
              {this.state.details}
            </pre>
            {navigator.clipboard && (
              <button
                type="button"
                onClick={this.handleCopy}
                style={{
                  border: '1px solid #38020c',
                  background: 'transparent',
                  color: '#ffaebe',
                  padding: '0.4rem 1rem',
                  borderRadius: '0.5rem',
                  cursor: 'pointer',
                }}
              >
                {this.state.copied ? 'Copied' : 'Copy details'}
              </button>
            )}
          </details>
        )}
      </div>
    );
  }
}
