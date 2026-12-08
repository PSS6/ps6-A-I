import React from 'react';
import { motion } from 'motion/react';
import type { PlanName } from '../lib/plugins';
import type { PlanState } from '../lib/storage';

interface PricingPageProps {
  plan: PlanState;
  onSelectPlan: (name: PlanName, price: string) => void;
}

const cardEase = [0.22, 1, 0.36, 1] as const;

export const PricingPage: React.FC<PricingPageProps> = ({ plan, onSelectPlan }) => {
  return (
    <div className="pricing-page">
      <motion.div
        className="pricing-heading"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: cardEase }}
      >
        <div className="eyebrow">PS6 AI MEMBERSHIPS</div>
        <h1>Choose Your Intelligence</h1>
        <p>Start free, then upgrade when you need more power.</p>
      </motion.div>

      <motion.div
        className="current-plan"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.06, ease: cardEase }}
      >
        <div>
          <strong>
            Your Current Plan: <span>{plan.name}</span>
          </strong>
          <small>
            {plan.until
              ? `Demo access until ${new Date(plan.until).toLocaleDateString()}`
              : 'Free access · No expiry'}
          </small>
        </div>
        <span className="plan-state">● ACTIVE</span>
      </motion.div>

      <div className="pricing-grid">
        <motion.article
          className="plan-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.1, ease: cardEase }}
          whileHover={{ y: -4 }}
        >
          <div className="plan-tag">START HERE</div>
          <h2>Free Plan</h2>
          <div className="plan-desc">Starter AI and everyday browser tools.</div>
          <div className="plan-price">
            $0 <small>/ forever</small>
          </div>
          <ul className="plan-features">
            <li>General AI chat</li>
            <li>7 starter plugins</li>
            <li>Basic text responses</li>
            <li>Basic code snippets in chat</li>
          </ul>
          <button
            type="button"
            className="plan-choose"
            onClick={() => onSelectPlan('Free Plan', '$0')}
          >
            Choose Free
          </button>
        </motion.article>

        <motion.article
          className="plan-card pro"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.16, ease: cardEase }}
          whileHover={{ y: -4 }}
        >
          <div className="plan-tag">POPULAR CHOICE</div>
          <h2>Pro Plan</h2>
          <div className="plan-desc">Research, files and creative tools.</div>
          <div className="plan-price">
            $10 <small>/ month</small>
          </div>
          <ul className="plan-features">
            <li>Everything in Free</li>
            <li>File analysis and advanced tools</li>
            <li>Code Studio live preview</li>
            <li>13 plugins unlocked</li>
            <li>Image Studio (XKiro API supported)</li>
          </ul>
          <button
            type="button"
            className="plan-choose"
            onClick={() => onSelectPlan('Pro Plan', '$10/month')}
          >
            Choose Pro
          </button>
        </motion.article>

        <motion.article
          className="plan-card developer"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.22, ease: cardEase }}
          whileHover={{ y: -4 }}
        >
          <div className="plan-tag">FOR CREATORS</div>
          <h2>Developer Plan</h2>
          <div className="plan-desc">Complete creator and developer workspace.</div>
          <div className="plan-price">
            $25 <small>/ month</small>
          </div>
          <ul className="plan-features">
            <li>Everything in Pro</li>
            <li>All 18 plugins unlocked</li>
            <li>Deep response mode</li>
            <li>Complete website / debugging prompts</li>
            <li>Code Studio HTML export</li>
          </ul>
          <button
            type="button"
            className="plan-choose"
            onClick={() => onSelectPlan('Developer Plan', '$25/month')}
          >
            Choose Developer
          </button>
        </motion.article>

        <motion.article
          className="plan-card enterprise"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.28, ease: cardEase }}
          whileHover={{ y: -4 }}
        >
          <div className="plan-tag">FOR TEAMS</div>
          <h2>Enterprise Plan</h2>
          <div className="plan-desc">Developer features for larger projects.</div>
          <div className="plan-price">
            $99 <small>/ month</small>
          </div>
          <ul className="plan-features">
            <li>Everything in Developer</li>
            <li>All 18 plugins unlocked</li>
            <li>Highest demo feature tier</li>
            <li>Team management not connected yet</li>
            <li>Custom infrastructure not connected yet</li>
          </ul>
          <button
            type="button"
            className="plan-choose"
            onClick={() => onSelectPlan('Enterprise Plan', '$99/month')}
          >
            Choose Enterprise
          </button>
        </motion.article>
      </div>

      <p className="pricing-note">
        Plan selection is a local browser demo for 30 days. No payment is collected; this demo does
        not verify subscriptions or actually change API quotas.
      </p>
    </div>
  );
};
