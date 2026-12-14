// The document form of a record: the same patient and composition, with its clinical entries replaced by one PDF.
export const asDocument = (bundle) => {
  const kept = bundle.entry.filter((e) => ["Composition", "Patient", "Practitioner", "Organization"].includes(e.resource.resourceType));
  const pdfUrl = "urn:uuid:pdf-attachment";
  const document = {
    fullUrl: pdfUrl,
    resource: {
      resourceType: "DocumentReference",
      status: "current",
      content: [{ attachment: { contentType: "application/pdf", data: "JVBERi0x" } }],
    },
  };
  const entry = kept.map((e) =>
    e.resource.resourceType === "Composition"
      ? {
          ...e,
          resource: {
            ...e.resource,
            title: e.resource.title.replace("(test data)", "document (test data)"),
            section: [{ title: e.resource.title, entry: [{ reference: pdfUrl }] }],
          },
        }
      : e,
  );
  return { ...bundle, entry: [...entry, document] };
};
