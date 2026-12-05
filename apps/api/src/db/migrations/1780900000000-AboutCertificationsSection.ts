import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  withCertificationsSection,
  withoutCertificationsSection,
  type StoredContent,
} from '../content-changes/about-certifications-section';

/**
 * About gets a "Courses & certifications" section between Experience and Recommendations.
 * Existing About drafts get it (its title and lede in both languages, no certificates) and the
 * eyebrows after it are renumbered, so the admin shows it ready to fill. Only the draft changes:
 * the website keeps the live version until the next save (a section without certificates is
 * hidden there anyway). The version goes up, so an editor opened before the change gets a
 * conflict instead of saving the old section list.
 */
export class AboutCertificationsSection1780900000000 implements MigrationInterface {
  name = 'AboutCertificationsSection1780900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.rewriteAboutDraft(queryRunner, withCertificationsSection);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.rewriteAboutDraft(queryRunner, withoutCertificationsSection);
  }

  private async rewriteAboutDraft(
    queryRunner: QueryRunner,
    rewrite: (content: StoredContent) => StoredContent | null,
  ): Promise<void> {
    const pages: { id: string; draft: StoredContent }[] = await queryRunner.query(
      `SELECT "id", "draft" FROM "pages" WHERE "key" = 'about'`,
    );
    for (const page of pages) {
      const draft = rewrite(page.draft);
      if (!draft) continue;
      await queryRunner.query(
        `UPDATE "pages" SET "draft" = $1::jsonb, "version" = "version" + 1 WHERE "id" = $2`,
        [JSON.stringify(draft), page.id],
      );
    }
  }
}
