import { format } from 'date-fns';
import { APP_NAME, CONTENT_TYPES, POST_STATUSES } from './constants.js';

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Mitigate CSV formula injection (Excel/Sheets)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateCell(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return '';
  return format(d, 'dd-MM-yyyy HH:mm');
}

function formatLinksCell(links) {
  if (!Array.isArray(links) || links.length === 0) return '';
  return links
    .filter((l) => l && l.url)
    .map((l) => (l.label ? `${l.label}: ${l.url}` : l.url))
    .join(' | ');
}

export function buildPostsCsv(posts = []) {
  const headers = [
    'Title',
    'Type',
    'Subject',
    'Status',
    'Due Date',
    'Pinned',
    'Scheduled Publish',
    'Links',
    'Created At',
    'Content',
  ];

  const rows = posts.map((post) => {
    const subjectLabel = post.subjects
      ? `${post.subjects.code ? `${post.subjects.code} - ` : ''}${post.subjects.name || ''}`
      : '';
    return [
      post.title || '',
      CONTENT_TYPES[post.type]?.label || post.type || '',
      subjectLabel,
      POST_STATUSES[post.status]?.label || post.status || '',
      formatDateCell(post.due_date),
      post.is_pinned ? 'Yes' : 'No',
      formatDateCell(post.publish_at),
      formatLinksCell(post.links),
      formatDateCell(post.created_at),
      (post.content || '').replace(/\r?\n/g, ' '),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function exportPostsToCSV(posts = [], filename) {
  if (!Array.isArray(posts) || posts.length === 0) {
    throw new Error('No posts available to export.');
  }
  const csvContent = buildPostsCsv(posts);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const stamp = format(new Date(), 'yyyy-MM-dd');
  link.href = url;
  link.download = filename || `batchhub-posts-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPostsToPDF(posts = [], { title = `${APP_NAME} — Posts Export`, subtitle = '' } = {}) {
  if (!Array.isArray(posts) || posts.length === 0) {
    throw new Error('No posts available to export.');
  }

  const generatedAt = format(new Date(), 'dd MMM yyyy, h:mm a');
  const rowsHtml = posts
    .map((post, idx) => {
      const subjectLabel = post.subjects
        ? `${post.subjects.code ? `${post.subjects.code} — ` : ''}${post.subjects.name || ''}`
        : '—';
      const typeLabel = CONTENT_TYPES[post.type]?.label || post.type || '';
      const statusLabel = POST_STATUSES[post.status]?.label || post.status || '';
      const dueStr = formatDateCell(post.due_date) || '—';
      const linksList = Array.isArray(post.links)
        ? post.links
            .filter((l) => l && l.url && /^(https?:\/\/|mailto:)/i.test(String(l.url).trim()))
            .map(
              (l) =>
                `<div><a href="${escapeHtml(l.url)}">${escapeHtml(l.label || l.url)}</a></div>`
            )
            .join('')
        : '';

      return `
        <tr>
          <td class="num">${String(idx + 1).padStart(2, '0')}</td>
          <td>
            <div class="post-title">${escapeHtml(post.title || '')}</div>
            ${post.content ? `<div class="post-excerpt">${escapeHtml(post.content.slice(0, 180))}${post.content.length > 180 ? '…' : ''}</div>` : ''}
            ${linksList ? `<div class="post-links">${linksList}</div>` : ''}
          </td>
          <td>${escapeHtml(typeLabel)}</td>
          <td>${escapeHtml(subjectLabel)}</td>
          <td>${escapeHtml(statusLabel)}${post.is_pinned ? '<br/><span class="pin">PINNED</span>' : ''}</td>
          <td class="nowrap">${escapeHtml(dueStr)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Arial, sans-serif;
      color: #181716;
      background: #ffffff;
      margin: 0;
      padding: 32px;
      line-height: 1.45;
    }
    header {
      border-bottom: 2px solid #181716;
      padding-bottom: 14px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    h1 {
      font-family: Georgia, 'Playfair Display', serif;
      font-size: 26px;
      margin: 0;
      letter-spacing: -0.02em;
    }
    .subtitle {
      font-size: 12px;
      color: #555;
      margin-top: 4px;
    }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #555;
      white-space: nowrap;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    th {
      text-align: left;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      font-size: 10px;
      padding: 8px;
      border-bottom: 1px solid #181716;
      background: #f5f4f0;
    }
    td {
      padding: 9px 8px;
      border-bottom: 1px solid #e2ddd3;
      vertical-align: top;
    }
    .num {
      color: #888;
      font-family: monospace;
      width: 32px;
    }
    .post-title {
      font-weight: 600;
      font-size: 12px;
      color: #111;
    }
    .post-excerpt {
      color: #555;
      font-size: 10.5px;
      margin-top: 3px;
    }
    .post-links {
      margin-top: 4px;
      font-size: 10px;
    }
    .post-links a {
      color: #a86a24;
      text-decoration: none;
    }
    .pin {
      display: inline-block;
      margin-top: 2px;
      font-size: 9px;
      font-weight: 700;
      color: #a86a24;
      letter-spacing: 0.05em;
    }
    .nowrap { white-space: nowrap; }
    footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #e2ddd3;
      font-size: 10px;
      color: #777;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 12px; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(title)}</h1>
      ${subtitle ? `<div class="subtitle">${escapeHtml(subtitle)}</div>` : ''}
    </div>
    <div class="meta">
      <div>${posts.length} post${posts.length === 1 ? '' : 's'}</div>
      <div>Generated ${escapeHtml(generatedAt)}</div>
    </div>
  </header>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Title &amp; Summary</th>
        <th>Type</th>
        <th>Subject</th>
        <th>Status</th>
        <th>Due Date</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <footer>
    <span>${escapeHtml(APP_NAME)}</span>
    <span>Exported via Admin Dashboard</span>
  </footer>
</body>
</html>`;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    throw new Error('Pop-up blocked. Please allow pop-ups to export as PDF.');
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch {
      // User may have closed the preview window
    }
  }, 250);
}
