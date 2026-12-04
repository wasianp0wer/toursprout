# Publishing your tour

When your tour is ready, you can see it as a visitor will, keep a copy of it,
and turn it into a website to put online. This guide also explains what
closing a tour does, because closing deletes it.

## Publishing vs. Saving

The top of the editor has two buttons that download a file. They are for
different things:

- **Save file** saves **the tour itself**, as a Toursprout file ending in
  `.tsp`. It holds everything: stops, text, photographs and recordings. Keep
  it, send it to someone, or bring it back into Toursprout later by dragging
  it onto the welcome page. It is the only copy of your work outside the
  editor.
- **Publish site** saves **a compiled static website**, as a `.zip` file. Unzip it and put the
  folder on any web host, and visitors can take the tour. You cannot open it
  in Toursprout again to keep editing.

## Preview the tour

1. Click **Preview** at the top of the editor.
2. The tour opens as a visitor will see it, at the first stop. Move between
   stops with **Next** and **Previous**, or click a numbered pin on the map.
3. Use your browser's back button to return to the editor.

The preview shows what was last saved, so wait for **All changes saved** before
you click it. The preview shows what your published tour will look like.

## Keeping a saved copy of your tour

1. Click **Save file** at the top of the editor.
2. Your browser downloads a file named after your tour, ending in `.tsp`.

Do this often, and always before you close a tour. A tour you have not touched
for three months is removed from the server.

## Publish the site

1. Click **Publish site** at the top of the editor.
2. Your browser downloads a file named after your tour, ending in `-site.zip`.
3. Upload it to your web host, as you would any other website. If your host
   uses cPanel, follow the steps below.

The site needs nothing from Toursprout once it is online. If you change the
tour later, publish it again and upload the new copy in place of the old.

### Put the site online with cPanel

Most hosts give you a control panel called cPanel. This can be used to host your
Toursprout tour on your website. To do so:

1. Log in to cPanel from your hosting provider's website.
2. Under **Tools**, click **File Manager**.
3. You see a list of folders. Double-click **public_html**.
4. Click **Upload**.
5. Drag your `-site.zip` file into the uploader. Make sure it is the `.zip`
   from **Publish site**, not the `.tsp` from **Export bundle**.
6. Go back to the File Manager. Right-click your `.zip` and click **Extract**.
   After `public_html/`, type a name for the folder your tour will live in,
   with no spaces (for example, `walking-tour`). Then click **Extract Files**.
7. Check your work: visit your website followed by the folder name, for
   example `example.com/walking-tour`, and make sure the tour opens and works.

To update the tour later, upload the new `.zip` and extract it into the same
folder, replacing the old files.

## Close a tour

Closing a tour deletes it from the server. There is no undo. Close a tour only
when you have the `.tsp` file, or do not want the tour any more.

1. Click **Close tour** at the top right of the editor. A box opens that says
   how many stops and media files the tour has.
2. Click **Download tour.tsp** to keep a copy. When it has downloaded, the box
   shows its size: check that the file is in your downloads.
   If you do not want a copy, tick "I know this tour will be deleted, and I do
   not want a copy of it" instead.
3. Click **Close and delete**. It stays greyed out until you have done one of
   the two things in step 2.

You are back on the welcome page, ready for another tour. To change your mind
instead, click **Keep working**.
