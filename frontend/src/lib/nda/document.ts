/**
 * Turns validated (or partially filled) form data into the document model.
 *
 * This module is deliberately free of React and of any PDF library: it is the
 * single source of truth for clause wording and numbering, and is the piece
 * most likely to move to a backend service later.
 */

import { type Block, type SignatureBlock } from "./types";
import { describeParty, formatDate, formatYears, orPlaceholder } from "./format";
import { type NdaFormData } from "./schema";

interface ClauseTemplate {
  heading: string;
  body: string[];
}

export function buildNdaDocument(data: NdaFormData): Block[] {
  const partyA = describeParty(data.partyA, "Party A");
  const partyB = describeParty(data.partyB, "Party B");
  const effectiveDate = formatDate(data.effectiveDate);
  const purpose = orPlaceholder(data.purpose, "Purpose of Disclosure");
  const governingLaw = orPlaceholder(data.governingLaw, "Governing Law");
  const venue = orPlaceholder(data.venue, "Venue");
  const term = formatYears(data.confidentialityTermYears);

  const clauses = buildClauses({ governingLaw, venue, term });

  const signatures: SignatureBlock[] = [
    { entityName: orPlaceholder(data.partyA.name, "Party A Name") },
    { entityName: orPlaceholder(data.partyB.name, "Party B Name") },
  ];

  return [
    { kind: "title", text: "Mutual Non-Disclosure Agreement" },
    {
      kind: "paragraph",
      text:
        `This Mutual Non-Disclosure Agreement (this “Agreement”) is entered into as of ` +
        `${effectiveDate} (the “Effective Date”) by and between ${partyA}, and ${partyB}. ` +
        `Each of the foregoing may be referred to individually as a “Party” and collectively as the “Parties.”`,
    },
    {
      kind: "paragraph",
      text:
        `The Parties wish to explore ${purpose} (the “Purpose”). In connection with the Purpose, ` +
        `each Party may disclose to the other certain confidential and proprietary information. ` +
        `This Agreement sets out the terms on which that information is disclosed and protected.`,
    },
    {
      kind: "paragraph",
      text:
        "NOW, THEREFORE, in consideration of the mutual covenants contained in this Agreement, " +
        "and for other good and valuable consideration, the receipt and sufficiency of which are " +
        "hereby acknowledged, the Parties agree as follows:",
    },
    ...clauses.map((clause, index): Block => ({
      kind: "clause",
      number: index + 1,
      heading: clause.heading,
      body: clause.body,
    })),
    {
      kind: "paragraph",
      emphasis: true,
      text:
        "IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.",
    },
    { kind: "signatures", parties: signatures },
  ];
}

function buildClauses(values: {
  governingLaw: string;
  venue: string;
  term: string;
}): ClauseTemplate[] {
  const { governingLaw, venue, term } = values;

  return [
    {
      heading: "Confidential Information",
      body: [
        "“Confidential Information” means any non-public information disclosed by one Party (the " +
          "“Disclosing Party”) to the other Party (the “Receiving Party”) in connection with the " +
          "Purpose, whether disclosed orally, in writing, or in any other form, that is either " +
          "designated as confidential at the time of disclosure or that a reasonable person would " +
          "understand to be confidential given the nature of the information and the circumstances " +
          "of its disclosure.",
        "Confidential Information includes, without limitation, business and financial information, " +
          "customer and supplier lists, pricing, product plans and roadmaps, designs, source code, " +
          "technical data, know-how, research, and the existence and content of the discussions " +
          "between the Parties relating to the Purpose.",
      ],
    },
    {
      heading: "Exclusions",
      body: [
        "Confidential Information does not include information that: (a) is or becomes publicly " +
          "available through no act or omission of the Receiving Party; (b) was rightfully known to " +
          "the Receiving Party without restriction before its disclosure by the Disclosing Party; " +
          "(c) is rightfully obtained by the Receiving Party from a third party without restriction " +
          "and without breach of any obligation of confidentiality; or (d) is independently " +
          "developed by the Receiving Party without use of or reference to the Confidential " +
          "Information.",
      ],
    },
    {
      heading: "Obligations of the Receiving Party",
      body: [
        "The Receiving Party shall hold the Confidential Information in strict confidence and shall " +
          "not disclose it to any third party except as expressly permitted by this Agreement. The " +
          "Receiving Party shall protect the Confidential Information using at least the degree of " +
          "care it uses to protect its own confidential information of a similar nature, and in no " +
          "event less than a reasonable degree of care.",
        "The Receiving Party shall use the Confidential Information solely for the Purpose and for " +
          "no other purpose. The Receiving Party may disclose Confidential Information to its " +
          "directors, officers, employees, and professional advisers who have a genuine need to know " +
          "it for the Purpose, provided that each such recipient is bound by confidentiality " +
          "obligations no less protective than those in this Agreement. The Receiving Party remains " +
          "responsible for any breach of this Agreement by such recipients.",
      ],
    },
    {
      heading: "Compelled Disclosure",
      body: [
        "If the Receiving Party is required by law, regulation, or valid court or governmental order " +
          "to disclose any Confidential Information, it may do so provided that, to the extent " +
          "legally permitted, it gives the Disclosing Party prompt written notice so that the " +
          "Disclosing Party may seek a protective order or other appropriate remedy. The Receiving " +
          "Party shall disclose only that portion of the Confidential Information that it is legally " +
          "required to disclose.",
      ],
    },
    {
      heading: "Term and Survival",
      body: [
        `This Agreement commences on the Effective Date and continues until terminated by either ` +
          `Party on thirty (30) days' prior written notice to the other Party. The obligations of ` +
          `confidentiality and non-use set out in this Agreement survive termination and continue ` +
          `for a period of ${term} from the date of disclosure of the relevant Confidential ` +
          `Information.`,
      ],
    },
    {
      heading: "Return or Destruction of Materials",
      body: [
        "Upon the Disclosing Party's written request, the Receiving Party shall promptly return or " +
          "destroy all materials containing Confidential Information and shall certify such " +
          "destruction in writing if requested. The Receiving Party may retain copies required by " +
          "law or by its routine automated backup procedures, which copies remain subject to this " +
          "Agreement for as long as they are retained.",
      ],
    },
    {
      heading: "No License or Warranty",
      body: [
        "All Confidential Information remains the property of the Disclosing Party. Nothing in this " +
          "Agreement grants the Receiving Party any licence or right in or to any patent, copyright, " +
          "trademark, trade secret, or other intellectual property of the Disclosing Party, whether " +
          "by implication, estoppel, or otherwise.",
        "All Confidential Information is provided “as is.” The Disclosing Party makes no " +
          "representation or warranty, express or implied, as to its accuracy or completeness.",
      ],
    },
    {
      heading: "No Obligation to Proceed",
      body: [
        "Nothing in this Agreement obliges either Party to disclose any particular information, to " +
          "proceed with the Purpose, or to enter into any further agreement or business relationship " +
          "with the other Party. Each Party may terminate discussions relating to the Purpose at any " +
          "time.",
      ],
    },
    {
      heading: "Remedies",
      body: [
        "Each Party acknowledges that a breach of this Agreement may cause the other Party " +
          "irreparable harm for which monetary damages would be an inadequate remedy. Accordingly, " +
          "the non-breaching Party is entitled to seek injunctive or other equitable relief, without " +
          "the requirement to post a bond, in addition to any other remedies available to it at law " +
          "or in equity.",
      ],
    },
    {
      heading: "Governing Law and Venue",
      body: [
        `This Agreement is governed by and construed in accordance with the laws of ${governingLaw}, ` +
          `without regard to its conflict of laws principles. The Parties submit to the exclusive ` +
          `jurisdiction of the courts located in ${venue} for the resolution of any dispute arising ` +
          `out of or relating to this Agreement.`,
      ],
    },
    {
      heading: "General",
      body: [
        "This Agreement constitutes the entire agreement between the Parties with respect to its " +
          "subject matter and supersedes all prior discussions and understandings relating to it. " +
          "It may be amended only by a written instrument signed by both Parties.",
        "Neither Party may assign this Agreement without the other Party's prior written consent, " +
          "except to a successor in connection with a merger or a sale of substantially all of its " +
          "assets. If any provision of this Agreement is held to be unenforceable, that provision " +
          "shall be modified to the minimum extent necessary to make it enforceable and the " +
          "remaining provisions shall continue in full force and effect. A failure to enforce any " +
          "provision is not a waiver of it.",
        "This Agreement may be executed in counterparts, each of which is deemed an original and " +
          "all of which together constitute one and the same instrument. Signatures transmitted " +
          "electronically are deemed original signatures.",
      ],
    },
  ];
}
