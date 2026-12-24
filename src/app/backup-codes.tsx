export function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="border-control rounded-panel grid gap-3 border bg-white p-4">
      <p className="text-ink font-semibold">Your backup codes</p>
      <p>
        Each one signs you in once if you lose your phone. Write them down or keep them in a
        password manager. They are not shown again.
      </p>
      <ul className="text-ink grid grid-cols-2 gap-x-6 gap-y-1 font-mono">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </div>
  );
}
