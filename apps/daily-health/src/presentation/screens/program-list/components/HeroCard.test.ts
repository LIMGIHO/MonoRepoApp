import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  'src/presentation/screens/program-list/components/HeroCard.tsx',
  'utf8'
);

const styleBlock = (name: string): string => {
  const match = source.match(new RegExp(`\\n  ${name}: \\{([\\s\\S]*?)\\n  \\},`));
  if (!match) throw new Error(`style not found: ${name}`);
  return match[1];
};

describe('히어로 카드 배치', () => {
  it('모든 폭에서 세로로 쌓는다', () => {
    expect(styleBlock('heroCard')).toContain("flexDirection: 'column'");
    expect(styleBlock('heroCard')).not.toContain("flexDirection: 'row'");
  });

  it('최근 운동 카드가 전폭을 쓴다', () => {
    expect(styleBlock('heroStats')).toContain("width: '100%'");
  });

  it('폭에 따라 배치를 다시 나누지 않는다', () => {
    expect(styleBlock('heroCardCompact')).not.toContain('flexDirection');
  });

  it('좁은 화면에서는 마지막 운동과 오늘 예정을 세로로 쌓는다', () => {
    expect(styleBlock('recentMetaRowCompact')).toContain("flexDirection: 'column'");
  });

  it('세로로 쌓을 때는 메타 카드의 flex를 풀어 높이가 접히지 않게 한다', () => {
    expect(styleBlock('recentMetaCardCompact')).toContain('flex: 0');
    expect(source).toContain('recentMetaCardCompact');
  });

  it('인사말 영역을 flex로 접지 않는다', () => {
    // 세로 배치에서는 부모 높이가 내용으로 정해지므로 flex: 1이 높이 0으로 접힌다.
    expect(styleBlock('heroTextGroup')).not.toContain('flex: 1');
  });

  it('운동 시작과 프리미엄 구독을 가로로 나란히 둔다', () => {
    expect(styleBlock('heroActions')).toContain("flexDirection: 'row'");
    expect(styleBlock('primaryCta')).toContain('flex: 1');
    expect(styleBlock('subscribeCta')).toContain('flex: 1');
  });

  it('마지막 운동과 오늘 예정을 가로로 나란히 둔다', () => {
    expect(source).toContain('recentMetaRow');
    expect(styleBlock('recentMetaRow')).toContain("flexDirection: 'row'");
  });
});
