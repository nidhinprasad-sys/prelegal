"""What the product knows about each document beyond its template text.

Two things cannot be read off a template and so live here:

* **Field guidance.** A template tells us a slot is called `General Cap Amount`;
  it does not tell us how to ask a human for one. The descriptions below are
  written for the assistant, and are the difference between a useful question and
  "please provide the General Cap Amount".
* **How documents relate.** Three of these supplement another agreement rather
  than standing alone, which the assistant needs to know before recommending one.

Names, prose descriptions, and source URLs are *not* here — they come from
`catalog.json` at the project root, which is already the declared catalogue.
"""

import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

#: The MNDA cover page is a companion to `mutual-nda`, not an agreement in its
#: own right, and the product generates cover pages itself. Excluded from the
#: list of documents a user can choose.
COVER_PAGE_FILENAME = "mutual-nda-coverpage.md"


@dataclass(frozen=True)
class FieldSpec:
    """How to ask a human for one key term's value."""

    #: Written for the assistant. It has the term's name already; this says what
    #: the value means and what good input looks like.
    description: str
    #: Optional fields can be left blank without blocking the document.
    required: bool = True


@dataclass(frozen=True)
class DocumentSpec:
    """A document's identity, merged from `catalog.json` and the notes here."""

    id: str
    name: str
    description: str
    filename: str
    #: Empty for a standalone agreement; otherwise the id of the agreement this
    #: one supplements.
    supplements: str = ""
    #: Reproducing this is a CC BY 4.0 condition.
    attribution: str = ""
    #: Terms this document uses that the shared specs do not describe well enough
    #: on their own, e.g. `Term` means something different per agreement.
    overrides: dict[str, FieldSpec] = field(default_factory=dict)


# --------------------------------------------------------------------------
# Field guidance, keyed by the key term exactly as the templates spell it.
# A term means the same thing wherever it appears, so these are shared.
# --------------------------------------------------------------------------

_PARTY = "Full legal name of the {role}, e.g. 'Acme Holdings, Inc.'"
_CAP = (
    "A liability cap, either a currency amount like '$100,000' or a formula like "
    "'2x the fees paid in the previous 12 months'."
)
_CLAIMS = (
    "Which kinds of claim fall into this category. Accept 'None' if the user does not "
    "want any, and offer the usual examples if they are unsure."
)

FIELD_SPECS: dict[str, FieldSpec] = {
    # Parties
    "Provider": FieldSpec(_PARTY.format(role="party supplying the product or services")),
    "Customer": FieldSpec(_PARTY.format(role="party buying or receiving the product")),
    "Company": FieldSpec(_PARTY.format(role="company the agreement is with")),
    "Partner": FieldSpec(_PARTY.format(role="partner company")),
    "First Party": FieldSpec(_PARTY.format(role="first party to the agreement")),
    "Second Party": FieldSpec(_PARTY.format(role="second party to the agreement")),
    "Notice Address": FieldSpec(
        "Where formal notices are sent. An email address or a postal address, one per party."
    ),
    # Dates and periods
    "Effective Date": FieldSpec("The date the agreement takes effect, as YYYY-MM-DD."),
    "BAA Effective Date": FieldSpec(
        "The date this Business Associate Agreement takes effect, as YYYY-MM-DD."
    ),
    "End Date": FieldSpec("The date the agreement ends, as YYYY-MM-DD.", required=False),
    "Order Date": FieldSpec("The date of the order, as YYYY-MM-DD."),
    "Term": FieldSpec("How long the agreement runs, e.g. '12 months' or '2 years'."),
    "MNDA Term": FieldSpec(
        "How long the NDA itself lasts, e.g. '2 years from the Effective Date', or "
        "'until terminated' for an open-ended term."
    ),
    "Term of Confidentiality": FieldSpec(
        "How long confidentiality obligations survive, e.g. '5 years from disclosure' "
        "or 'in perpetuity' for trade secrets."
    ),
    "Subscription Period": FieldSpec(
        "The length of one subscription term, e.g. '12 months', and whether it renews."
    ),
    "SOW Term": FieldSpec("How long a Statement of Work runs, e.g. 'until the services are complete'."),
    "Pilot Period": FieldSpec("How long the pilot runs, e.g. '60 days from the Effective Date'."),
    "Warranty Period": FieldSpec("How long the software is warranted, e.g. '90 days from delivery'."),
    "Payment Period": FieldSpec("How long the customer has to pay an invoice, e.g. 'net 30 days'."),
    "Non-Renewal Notice Date": FieldSpec(
        "How far ahead a party must give notice to stop renewal, e.g. '30 days before the "
        "end of the current Subscription Period'."
    ),
    "Breach Notification Period": FieldSpec(
        "How quickly a breach of protected health information must be reported, e.g. "
        "'within 5 business days of discovery'."
    ),
    "Rejection Period": FieldSpec(
        "How long the customer has to reject a deliverable, e.g. '10 business days after delivery'.",
        required=False,
    ),
    "Resubmission Period": FieldSpec(
        "How long the provider has to fix and resubmit a rejected deliverable, e.g. '10 business days'.",
        required=False,
    ),
    "Time of Assignment": FieldSpec(
        "When ownership of deliverables transfers to the customer, e.g. 'on full payment' "
        "or 'on creation'."
    ),
    "Duration of Processing": FieldSpec(
        "How long personal data will be processed, e.g. 'for the term of the Agreement'."
    ),
    # Law and forum
    "Governing Law": FieldSpec("The law governing the agreement, e.g. 'the State of Delaware'."),
    "Chosen Courts": FieldSpec(
        "The courts that will hear disputes, e.g. 'the state and federal courts located in "
        "Wilmington, Delaware'."
    ),
    "Jurisdiction": FieldSpec(
        "Where legal proceedings must be brought, e.g. 'courts located in New Castle, DE'."
    ),
    "Governing Member State": FieldSpec(
        "The EU or EEA member state whose data protection law governs, e.g. 'Ireland'."
    ),
    # Commercial terms
    "Fees": FieldSpec("What is payable, and when. Accept 'None' if the arrangement is unpaid."),
    "Payment Process": FieldSpec(
        "How the customer pays, e.g. 'by invoice, net 30' or 'by credit card on the Order Date'."
    ),
    "Payment Schedule": FieldSpec("When payments fall due, e.g. 'monthly in arrears'."),
    "General Cap Amount": FieldSpec(_CAP),
    "Increased Cap Amount": FieldSpec(
        f"The higher cap that applies to the Increased Claims. {_CAP}", required=False
    ),
    "Increased Claims": FieldSpec(
        f"Claims carrying a higher liability cap than the general one. {_CLAIMS}", required=False
    ),
    "Unlimited Claims": FieldSpec(
        f"Claims excluded from the liability cap entirely. {_CLAIMS}", required=False
    ),
    "Provider Covered Claim": FieldSpec(
        "What the provider will indemnify the customer against, typically third-party claims "
        "that the product infringes intellectual property.",
        required=False,
    ),
    "Customer Covered Claim": FieldSpec(
        "What the customer will indemnify the provider against, typically claims arising from "
        "the customer's own data or use of the product.",
        required=False,
    ),
    "Company Covered Claim": FieldSpec(
        "What the company will indemnify the partner against.", required=False
    ),
    "Partner Covered Claim": FieldSpec(
        "What the partner will indemnify the company against.", required=False
    ),
    "Additional Warranties": FieldSpec(
        "Any warranties beyond the standard ones. Accept 'None' — that is the common answer.",
        required=False,
    ),
    "Insurance Minimums": FieldSpec(
        "Insurance the provider must carry, e.g. '$1,000,000 general liability'.", required=False
    ),
    # Product and usage
    "Permitted Uses": FieldSpec("What the customer may use the software for."),
    "Use Limitations": FieldSpec(
        "Limits on how the product may be used, e.g. a seat or volume cap.", required=False
    ),
    "License Limits": FieldSpec(
        "How many copies, seats, or installations the licence covers, e.g. '50 named users'."
    ),
    "Territory": FieldSpec("Where the partner may operate, e.g. 'the United States' or 'worldwide'."),
    "Deliverable": FieldSpec("What the provider will produce and hand over."),
    "Obligations": FieldSpec("What each party has committed to do under the partnership."),
    "Customer Obligations": FieldSpec(
        "What the customer must supply for the services to proceed, e.g. access, data, or staff time.",
        required=False,
    ),
    "Program": FieldSpec("What the design partner programme involves and what participation means."),
    "Purpose": FieldSpec(
        "Why the parties are exchanging confidential information, phrased to follow "
        "'in connection with', e.g. 'evaluating a potential commercial partnership'."
    ),
    "Brand Guidelines": FieldSpec(
        "Where the brand rules live, e.g. a URL or 'the guidelines attached as Exhibit A'.",
        required=False,
    ),
    "Agreement": FieldSpec(
        "The agreement this one supplements — its name and date, e.g. 'the Cloud Service "
        "Agreement dated 1 September 2026'."
    ),
    # Support and service levels
    "Technical Support": FieldSpec("What support is included, and through what channel."),
    "Support Channel": FieldSpec("Where support requests go, e.g. 'support@provider.com'."),
    "Target Uptime": FieldSpec("The uptime commitment as a percentage, e.g. '99.9%'."),
    "Target Response Time": FieldSpec(
        "How quickly support requests are acknowledged, e.g. 'within 4 business hours'."
    ),
    "Uptime Credit": FieldSpec("The credit given when uptime is missed, e.g. '5% of monthly fees'."),
    "Response Time Credit": FieldSpec(
        "The credit given when the response target is missed, e.g. '5% of monthly fees'."
    ),
    "Scheduled Downtime": FieldSpec(
        "Maintenance windows excluded from uptime, e.g. 'Sundays 02:00-04:00 UTC'.", required=False
    ),
    # Data protection and security
    "DPA": FieldSpec(
        "Whether a Data Processing Agreement applies, and which one.", required=False
    ),
    "Security Policy": FieldSpec(
        "Where the security policy lives, e.g. a URL or 'the policy attached as Exhibit B'."
    ),
    "Deletion Procedure": FieldSpec("How customer data is deleted when the agreement ends."),
    "Customer Policies": FieldSpec(
        "Customer policies the provider's staff must follow on site or on systems.", required=False
    ),
    "Provider Security Contact": FieldSpec(
        "Who to contact about security incidents, e.g. 'security@provider.com'."
    ),
    "Approved Subprocessors": FieldSpec(
        "Subprocessors the customer has approved, or where that list is published."
    ),
    "Categories of Personal Data": FieldSpec(
        "What kinds of personal data are processed, e.g. 'names, email addresses, IP addresses'."
    ),
    "Categories of Data Subjects": FieldSpec(
        "Whose personal data is processed, e.g. 'the customer's employees and end users'."
    ),
    "Nature and Purpose of Processing": FieldSpec(
        "Why the personal data is processed, e.g. 'to provide and support the Cloud Service'."
    ),
    "Frequency of Transfer": FieldSpec(
        "How often personal data is transferred, e.g. 'continuous' or 'monthly'."
    ),
    "Special Category Data": FieldSpec(
        "Whether any sensitive data (health, biometric, and similar) is processed. "
        "Accept 'None'.",
        required=False,
    ),
    "Special Category Data Restrictions or Safeguards": FieldSpec(
        "Extra protections for sensitive data. Accept 'None' when none is processed.",
        required=False,
    ),
    "Limitations": FieldSpec(
        "Limits on how protected health information may be used or disclosed.", required=False
    ),
    # AI
    "Training Data": FieldSpec(
        "What data, if any, the provider may train models on.", required=False
    ),
    "Training Purposes": FieldSpec(
        "What the provider may train models for.", required=False
    ),
    "Training Restrictions": FieldSpec(
        "Limits on training, e.g. 'must not train on Customer Input'.", required=False
    ),
    "Improvement Restrictions": FieldSpec(
        "Limits on using customer data to improve the AI services.", required=False
    ),
}


# --------------------------------------------------------------------------
# Relationships between documents. Everything else is read from catalog.json.
# --------------------------------------------------------------------------

#: Documents that supplement another agreement rather than standing alone,
#: mapped to what they supplement. The assistant is told about this so it can say
#: "that goes alongside a Cloud Service Agreement" instead of offering it bare.
SUPPLEMENTS: dict[str, str] = {
    "service-level-agreement": "cloud-service-agreement",
    "data-processing-agreement": "cloud-service-agreement",
    "ai-addendum": "cloud-service-agreement",
    "business-associate-agreement": "cloud-service-agreement",
}

#: Key terms that name a signing party. Their values head the cover page's
#: signature blocks as well as filling slots in the prose.
PARTY_TERMS: tuple[str, ...] = ("Provider", "Customer", "Company", "Partner")

#: Parties for documents whose Standard Terms never name them. The MNDA is the
#: only one: it is symmetric, so its prose says "each party" throughout and the
#: identities live solely on the Cover Page, which the product generates.
EXTRA_PARTIES: dict[str, tuple[str, ...]] = {
    "mutual-nda": ("First Party", "Second Party"),
}

#: Per-document guidance for terms whose meaning shifts with the agreement.
OVERRIDES: dict[str, dict[str, FieldSpec]] = {
    "design-partner-agreement": {
        "Term": FieldSpec(
            "How long the design partnership runs, e.g. '6 months from the Effective Date'."
        ),
        "Fees": FieldSpec(
            "What the partner pays, if anything. Design partnerships are often free — "
            "accept 'None'.",
            required=False,
        ),
    },
    "business-associate-agreement": {
        "Agreement": FieldSpec(
            "The underlying services agreement this BAA attaches to — its name and date."
        ),
    },
}


def spec_for(document_id: str, term: str) -> FieldSpec:
    """The guidance for one term, preferring a per-document override.

    Falls back to a bare restatement of the term so an unrecognised slot still
    produces a usable question rather than crashing the document.
    """
    override = OVERRIDES.get(document_id, {}).get(term)
    if override:
        return override

    return FIELD_SPECS.get(term, FieldSpec(f"The {term} for this agreement."))


@lru_cache
def load_documents(catalog_path: Path) -> tuple[DocumentSpec, ...]:
    """Reads `catalog.json` and merges in the relationships defined above."""
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    license_name = catalog.get("license", "CC BY 4.0")

    documents: list[DocumentSpec] = []
    for entry in catalog.get("templates", []):
        filename = entry["filename"]
        if filename == COVER_PAGE_FILENAME:
            continue

        document_id = filename.removesuffix(".md")
        documents.append(
            DocumentSpec(
                id=document_id,
                name=entry["name"],
                description=entry["description"],
                filename=filename,
                supplements=SUPPLEMENTS.get(document_id, ""),
                attribution=(
                    f"Based on {entry['name']} by Common Paper, used under {license_name}. "
                    f"Source: {entry.get('source_url', catalog.get('source', ''))}"
                ),
                overrides=OVERRIDES.get(document_id, {}),
            )
        )

    return tuple(documents)
