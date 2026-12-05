// Plain-language description of what a visual workflow does, for the read-only detail page.
// Walks the graph from the trigger along its primary path (default → branch 'yes' → split 'a'),
// bounded by a step guard. Returns [] for a flat/empty/malformed graph.

import i18n from '../../../i18n';
import { durationLabel } from '../automationConstants';

const recipientLabel = (key) => i18n.t(`automations:summary.recipients.${key}`, { defaultValue: i18n.t('automations:summary.recipients.fallback') });

const ENTITIES = ['lead', 'deal', 'contact', 'company', 'ticket', 'task', 'project', 'employee'];

const pretty = (s) => String(s || '').replace(/[_\s]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

function triggerPhrase(ev) {
  if (!ev) return i18n.t('automations:summary.starts');
  const parts = String(ev).split('_');
  const entity = parts.shift();
  const rest = parts.join(' ');
  if (ENTITIES.includes(entity) && rest) return `a ${entity} is ${rest}`;
  return pretty(ev).toLowerCase(); // scheduled / non-entity events
}

function condLine(c) {
  const op = String(c.operator || 'is').replace(/_/g, ' ');
  const needsValue = !['is_empty', 'is_not_empty', 'changed'].includes(c.operator);
  return `${c.field || '?'} ${op}${needsValue && (c.value ?? '') !== '' ? ` "${c.value}"` : ''}`;
}
const condsText = (conds) => (conds || []).map(condLine).join(' and ');

function delayPhrase(cfg) {
  const mode = cfg.mode || 'duration';
  if (mode === 'until_date') return i18n.t('automations:summary.waitUntilDate', { date: cfg.date || i18n.t('automations:summary.aSetDate') });
  if (mode === 'until_field') return `${i18n.t('automations:summary.waitUntilField', { field: pretty(cfg.field) || i18n.t('automations:summary.dateField') })}${cfg.offset_days ? i18n.t('automations:summary.offsetDays', { count: cfg.offset_days }) : ''}`;
  if (mode === 'weekday_time') return i18n.t('automations:summary.waitWeekday', { weekday: pretty(cfg.weekday || 'monday'), time: cfg.time || '09:00' });
  return i18n.t('automations:summary.waitDuration', { duration: durationLabel(cfg.amount, cfg.unit) });
}

export function actionPhrase(cfg) {
  const type = cfg.action_type;
  switch (type) {
    case 'send_email': return i18n.t('automations:summary.sendEmail', { recipient: cfg.to ? recipientLabel(cfg.to) === i18n.t('automations:summary.recipients.fallback') && !['assigned_user','record_owner','manager','client','project_team','hr','all_internal','specific_email'].includes(cfg.to) ? cfg.to : recipientLabel(cfg.to) : i18n.t('automations:summary.recipients.fallback') });
    case 'send_notification': return i18n.t('automations:summary.sendNotification', { recipient: cfg.to ? recipientLabel(cfg.to) : i18n.t('automations:summary.recipients.fallback') });
    case 'notify_manager': return i18n.t('automations:summary.notifyManager');
    case 'notify_team': return i18n.t('automations:summary.notifyTeam');
    case 'notify_client': return i18n.t('automations:summary.notifyClient');
    case 'assign_user': return i18n.t('automations:summary.assignTo', { role: pretty(cfg.role) || i18n.t('automations:summary.user'), method: pretty(cfg.method || 'round_robin') });
    case 'update_status': return i18n.t('automations:summary.setStatus', { status: cfg.status || '' });
    case 'update_field': return i18n.t('automations:summary.setField', { field: cfg.field || i18n.t('automations:summary.aField'), value: cfg.value ?? '' });
    case 'create_task': return cfg.title ? i18n.t('automations:summary.createTaskTitled', { title: cfg.title }) : i18n.t('automations:summary.createTask');
    case 'create_reminder': return cfg.title ? i18n.t('automations:summary.createReminderTitled', { title: cfg.title }) : i18n.t('automations:summary.createReminder');
    case 'create_deal': return cfg.title ? i18n.t('automations:summary.createDealTitled', { title: cfg.title }) : i18n.t('automations:summary.createDeal');
    case 'add_comment': return i18n.t('automations:summary.addComment');
    case 'log_activity': return i18n.t('automations:summary.logActivity');
    case 'webhook': return cfg.url ? i18n.t('automations:summary.webhookUrl', { url: cfg.url }) : i18n.t('automations:summary.webhook');
    default: return pretty(type) || i18n.t('automations:summary.runAction');
  }
}

function nodeOutcome(node) {
  if (!node) return i18n.t('automations:summary.stopOutcome');
  if (node.type === 'action') return actionPhrase(node.config || {}).toLowerCase();
  if (node.type === 'delay') return delayPhrase(node.config || {}).toLowerCase();
  if (node.type === 'split') return i18n.t('automations:summary.splitOutcome');
  if (node.type === 'branch') return i18n.t('automations:summary.branchOutcome');
  return i18n.t('automations:summary.stopOutcome');
}

export function summarizeWorkflow(automation) {
  const graph = automation?.graph || {};
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  if (!nodes.length) return [];

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const trigger = nodes.find((n) => n.type === 'trigger');
  if (!trigger) return [];

  const next = (id, branch = null) => edges.find((e) => e.source === id && (branch ? e.branch === branch : !e.branch))?.target || null;

  const steps = [];
  const tcfg = trigger.config || {};
  const enroll = tcfg.enrollment_conditions || tcfg.conditions || [];
  steps.push(i18n.t('automations:summary.whenPrefix', { phrase: triggerPhrase(tcfg.trigger_event || automation.trigger_event) }) + (enroll.length ? ` — ${i18n.t('automations:summary.onlyIf', { conds: condsText(enroll) })}` : ''));

  let cursor = next(trigger.id);
  let guard = 0;
  while (cursor && cursor !== 'end' && guard++ < 50) {
    const node = byId[cursor];
    if (!node || node.type === 'end') break;
    const cfg = node.config || {};

    if (node.type === 'action') {
      steps.push(actionPhrase(cfg));
      cursor = next(node.id);
    } else if (node.type === 'delay') {
      steps.push(delayPhrase(cfg));
      cursor = next(node.id);
    } else if (node.type === 'branch') {
      const noNode = byId[next(node.id, 'no')];
      const otherwise = (!noNode || noNode.type === 'end') ? i18n.t('automations:summary.otherwiseStop') : i18n.t('automations:summary.otherwise', { outcome: nodeOutcome(noNode) });
      steps.push(i18n.t('automations:summary.ifContinue', { conds: condsText(cfg.conditions) || i18n.t('automations:summary.conditionMatches'), otherwise }));
      cursor = next(node.id, 'yes');
    } else if (node.type === 'split') {
      const r = cfg.ratio ?? 50;
      steps.push(i18n.t('automations:summary.splitLine', { a: r, b: 100 - r }));
      cursor = next(node.id, 'a');
    } else {
      cursor = next(node.id);
    }
  }

  return steps;
}
