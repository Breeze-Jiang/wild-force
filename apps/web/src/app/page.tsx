const checks = [
  'Node.js / pnpm 版本合同',
  'Next.js Web / Route Handler',
  'Zod 运行时校验',
  'Vitest / Playwright 质量界面',
];

export default function FoundationPage() {
  return (
    <main className="foundation">
      <header className="foundation__header">
        <span className="foundation__brand">WILD FORCE</span>
        <span className="foundation__mode">ENGINEERING / 01</span>
      </header>

      <section
        className="foundation__content"
        aria-labelledby="foundation-title"
      >
        <p className="foundation__eyebrow">VERIFY THE GROUND.</p>
        <h1 id="foundation-title">工程地基已就绪</h1>
        <p className="foundation__summary">
          这个页面只证明正式工程可安装、可构建、可校验。未接入真实账号、数据库或模型。
        </p>

        <ul className="foundation__checks" aria-label="已建立的工程界面">
          {checks.map((check, index) => (
            <li key={check}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              {check}
            </li>
          ))}
        </ul>

        <a className="foundation__health" href="/api/health">
          CHECK HEALTH <span aria-hidden="true">↗</span>
        </a>
      </section>

      <footer className="foundation__footer">
        <span>阿野 / 健身知识 Agent</span>
        <span>LOCAL FOUNDATION</span>
      </footer>
    </main>
  );
}
