# Messages and user manual

## User manual content

Every addition to the manual (`manual.json`, in every locale) is weighed for its relevance at that
exact place before it is written, including when a code change seems to "complete" an existing
section. Information that helps the user find something, understand what they see, or avoid a
surprise belongs there, even when it describes something the application does on its own. Leave
out what only adds noise: the same content repeated in several places (write it once and refer to
it), generic interface behaviour that explains itself (closing a tab, zoom buttons, a confirmation
dialog's own text), and precise visual details (icons, tooltips, colours) that do not help the user
and go stale at the first interface change.
