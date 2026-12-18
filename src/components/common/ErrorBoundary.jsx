import { Component } from 'react';
import { ErrorState } from './Feedback.jsx';

/** Menangkap error render agar satu halaman yang gagal tidak membuat seluruh aplikasi blank. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  componentDidUpdate(previousProps) {
    if (this.state.error && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorState
          title="Halaman gagal ditampilkan"
          description={`${this.state.error.message || 'Terjadi kesalahan tak terduga.'} Data Anda tetap aman di penyimpanan browser.`}
          onRetry={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}
