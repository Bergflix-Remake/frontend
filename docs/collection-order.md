# Collection order in Strapi 5

The order applies to published collection rows on Home for everyone. It does
not change the films and series within a collection.

## API

- Add a sortable integer `position` to collections. Smaller values come first.
  Keep `GET /api/collections` available as before; Home reads the published
  list with `sort[0]=position:asc`, `sort[1]=id:asc` and `pagination[page]`.
- Add `GET /api/collection-order` for editors only. Return every published
  collection in that same order, in the form
  `{"data":[{"documentId":"…","title":"…"}]}` with `Cache-Control: no-store`.
  Do not paginate this endpoint.
- Add `PUT /api/collection-order` for editors only. Accept
  `{"data":{"expectedOrder":["a","b"],"order":["b","a"]}}` using Strapi
  `documentId`s. Return `204` after the change commits.
- Authorize both custom routes server-side using the site's existing Strapi
  Users & Permissions JWTs. Grant the actions to the editorial role only;
  leave them disabled for Public and Authenticated. If editors currently use
  only the Strapi admin panel, provision separate site editor accounts.
  Respond with `401` or `403` for unauthorized calls. The frontend shows the
  controls only after a successful editor GET.
- Validate the request shape, and update the order in one transaction
  serialized against other order writes and collection publications,
  removals and unpublishes. Compare `expectedOrder` with the complete current
  list inside the transaction. If they differ, return `409` without writes.
  Otherwise require `order` to be an exact permutation; return `400` for
  missing, duplicate or unknown IDs. Write consecutive positions, starting
  at 1. Invalidate any cache of the public collection list after commit.
  Do not give editors access to generic collection updates for this.

## Migration and rollout

1. Back up the database and suspend collection writes during the migration.
   Record the existing published Home row order from the collection API
   (including all pages) as a list of `documentId`s. Use that list as the
   migration input rather than relying on database row order.
2. Deploy the nullable integer field first. After Strapi has created its
   column, run the backfill in a transaction: verify the snapshot against the
   published set, then assign positions 1 through N in snapshot order. Check
   that none are missing or duplicated before enabling the editor routes.
3. If Draft & Publish is enabled, apply the position to both versions of
   each published document. Keep `position` out of editable content forms
   and preserve it on republish. An order change must not publish or
   overwrite pending content edits. Assign a position at the end on first
   publication; when a collection is removed or unpublished, close any
   gaps in the same serialized operation. If localized, apply the same
   position to all versions of a document so it has one global position.
4. Verify the public sorted response matches the snapshot, including across
   pages. Verify both custom routes reject visitors and ordinary users, two
   editors cannot overwrite one another's changes, and published order is
   visible in a fresh session without republishing pending edits. Deploy the
   frontend only after the backend field, backfill, and routes are live.
