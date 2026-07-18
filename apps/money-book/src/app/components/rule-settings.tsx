'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useCategories } from './categories-context';

export interface RuleSettingRow {
  id: string;
  pattern: string;
  match_field: 'counterparty' | 'memo' | 'bank';
  match_type: 'exact' | 'contains';
  category_key: string | null;
  enabled: boolean;
  priority: number;
}

/** 설정 팝업에서 관리하는 상대처·메모 기반 분류 규칙. 은행 기본 분류는 별도 탭에서 관리한다. */
export function RuleSettings({ ledgerId, rules }: { ledgerId: string; rules: RuleSettingRow[] }) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();
  const cats = useCategories();
  const [localRules, setLocalRules] = useState(() => rules.filter((r) => r.match_field !== 'bank'));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setLocalRules(rules.filter((r) => r.match_field !== 'bank'));
  }, [rules]);

  const patchRule = async (id: string, patch: Partial<RuleSettingRow>) => {
    const previous = localRules;
    setLocalRules((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
    setBusyId(id);
    const { error } = await supabase.from('category_rules').update(patch).eq('id', id).eq('ledger_id', ledgerId);
    setBusyId(null);
    if (error) {
      setLocalRules(previous);
      alert(`규칙 수정 실패: ${error.message}`);
      return;
    }
    router.refresh();
  };

  const deleteRule = async (id: string) => {
    const previous = localRules;
    setLocalRules((items) => items.filter((item) => item.id !== id));
    setBusyId(id);
    const { error } = await supabase.from('category_rules').delete().eq('id', id).eq('ledger_id', ledgerId);
    setBusyId(null);
    if (error) {
      setLocalRules(previous);
      alert(`규칙 삭제 실패: ${error.message}`);
      return;
    }
    router.refresh();
  };

  const visibleRules = localRules.filter((rule) =>
    rule.pattern.toLocaleLowerCase('ko-KR').includes(query.trim().toLocaleLowerCase('ko-KR')),
  );

  if (localRules.length === 0) {
    return <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>등록된 분류 규칙이 없습니다. 거래 목록에서 상대처를 선택한 뒤 “규칙 만들기”로 추가할 수 있습니다.</p>;
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="규칙 패턴 검색…"
        aria-label="분류 규칙 검색"
        style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
      />
      <p style={{ margin: 0, fontSize: 12, color: '#6b7280', lineHeight: 1.55 }}>
        <b>대상</b>은 규칙을 어디에서 찾을지 정합니다. <b>상대처</b>는 거래처 이름(예: 네이버페이, 스타벅스), <b>메모</b>는 은행이 전달한 거래 메모 안의 문구와 비교합니다.
      </p>
      {visibleRules.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>검색 결과가 없습니다.</p>
      ) : (
      <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 560 }}>
        <thead>
          <tr style={{ textAlign: 'left', color: '#6b7280', borderBottom: '1px solid #e5e7eb' }}>
            <th style={td}>패턴</th>
            <th style={td}>대상</th>
            <th style={td}>방식</th>
            <th style={td}>카테고리</th>
            <th style={td}>사용</th>
            <th style={td} />
          </tr>
        </thead>
        <tbody>
          {visibleRules.map((rule) => (
            <tr key={rule.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
              <td style={td}><strong>{rule.pattern}</strong></td>
              <td style={td}>
                <select value={rule.match_field} disabled={busyId === rule.id}
                  onChange={(e) => patchRule(rule.id, { match_field: e.target.value as 'counterparty' | 'memo' })} style={select}>
                  <option value="counterparty">상대처</option>
                  <option value="memo">메모</option>
                </select>
              </td>
              <td style={td}>
                <select value={rule.match_type} disabled={busyId === rule.id}
                  onChange={(e) => patchRule(rule.id, { match_type: e.target.value as 'exact' | 'contains' })} style={select}>
                  <option value="contains">포함</option>
                  <option value="exact">완전 일치</option>
                </select>
              </td>
              <td style={td}>
                <select value={rule.category_key ?? 'etc'} disabled={busyId === rule.id}
                  onChange={(e) => patchRule(rule.id, { category_key: e.target.value })} style={select}>
                  {cats.list.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
                </select>
              </td>
              <td style={td}>
                <input type="checkbox" checked={rule.enabled} disabled={busyId === rule.id}
                  onChange={(e) => patchRule(rule.id, { enabled: e.target.checked })} />
              </td>
              <td style={td}>
                <button onClick={() => deleteRule(rule.id)} disabled={busyId === rule.id}
                  style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', fontSize: 12 }}>
                  삭제
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      )}
    </div>
  );
}

const td: React.CSSProperties = { padding: '8px 6px', verticalAlign: 'middle' };
const select: React.CSSProperties = { padding: '5px 7px', border: '1px solid #d1d5db', borderRadius: 6, background: '#fff', fontSize: 12 };
