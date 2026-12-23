import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";

/** Heading and one narrow column: the frame of the sign-in, create, forgot and choose-password pages. */
export function AccountFormPage({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Your account" title={title} description={description} breadcrumbs={[{ label: title }]} />
      <Section aria-label={title} space="none" className="py-10 sm:py-16 lg:py-20">
        <div className="max-w-xl">{children}</div>
      </Section>
    </>
  );
}
