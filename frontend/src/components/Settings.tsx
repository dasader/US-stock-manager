import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { ChevronDown, Settings as SettingsIcon } from 'lucide-react';
import AccountSection from './settings/AccountSection';
import SplitSection from './settings/SplitSection';
import DataSection from './settings/DataSection';

// ---------------------------------------------------------------------------
// Accordion Section wrapper
// ---------------------------------------------------------------------------
function Section({
  id,
  title,
  icon,
  isOpen,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden border-border/60">
      <button
        type="button"
        onClick={() => onToggle(id)}
        className="flex w-full items-center justify-between px-5 py-4 text-left cursor-pointer
                   hover:bg-accent/30 transition-colors duration-150"
      >
        <span className="flex items-center gap-2.5 font-semibold text-base">
          {icon}
          {title}
        </span>
        <ChevronDown
          className={`h-5 w-5 text-muted-foreground transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      <div
        className="transition-[max-height] duration-300 ease-in-out overflow-hidden"
        style={{ maxHeight: isOpen ? '5000px' : '0px' }}
      >
        <div className={`border-t px-5 py-5 ${isOpen ? '' : 'invisible'}`}>
          {children}
        </div>
      </div>
    </Card>
  );
}

// ===========================================================================
// Main Settings component — 아코디언 셸 + 섹션 컴포넌트 조합
// ===========================================================================
export default function Settings() {
  const [openSection, setOpenSection] = useState<string | null>('accounts');
  const toggleSection = (id: string) =>
    setOpenSection((prev) => (prev === id ? null : id));

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-2">
        <SettingsIcon className="h-6 w-6 text-[#D4A853]" />
        <h1 className="text-2xl font-bold tracking-tight">설정</h1>
      </div>

      <Section
        id="accounts"
        title="계정 관리"
        icon={<span className="text-[#D4A853]">01</span>}
        isOpen={openSection === 'accounts'}
        onToggle={toggleSection}
      >
        <AccountSection />
      </Section>

      <Section
        id="splits"
        title="주식 분할/병합"
        icon={<span className="text-[#D4A853]">02</span>}
        isOpen={openSection === 'splits'}
        onToggle={toggleSection}
      >
        <SplitSection />
      </Section>

      <Section
        id="data"
        title="데이터 관리"
        icon={<span className="text-[#D4A853]">03</span>}
        isOpen={openSection === 'data'}
        onToggle={toggleSection}
      >
        <DataSection />
      </Section>
    </div>
  );
}
