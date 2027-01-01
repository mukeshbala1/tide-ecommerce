import React from 'react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export function StorefrontLayout({ children, flushTop = false }) {
  return (
    <div className="min-h-screen flex flex-col bg-tide-bg text-tide-text">
      <Navbar />
      <main className={flushTop ? 'flex-1' : 'flex-1'}>{children}</main>
      <Footer />
    </div>
  );
}
