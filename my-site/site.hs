--------------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
import           Data.Monoid (mappend)
import           Hakyll
import           Text.Pandoc.Options


--------------------------------------------------------------------------------
main :: IO ()
main = hakyll $ do
    match "images/*" $ do
        route   idRoute
        compile copyFileCompiler

    match ("favicon.svg" .||. "favicon.ico" .||. "apple-touch-icon.png" .||. "robots.txt") $ do
        route   idRoute
        compile copyFileCompiler

    match "fonts/**" $ do
        route   idRoute
        compile copyFileCompiler
        
    match "pdfs/*" $ do
        route   idRoute
        compile copyFileCompiler

    -- browser games: each game lives in games/<name>/. Its entry page
    -- games/<name>/index.html is served at /games/<name>.html, and every other
    -- file (scripts, sprites, ...) is copied as-is under /games/<name>/, so the
    -- entry page must reference them as "<name>/game.js" etc.
    match "games/*/index.html" $ do
        route   $ gsubRoute "/index\\.html$" (const ".html")
        compile copyFileCompiler

    match ("games/**" .&&. complement "games/*/index.html") $ do
        route   idRoute
        compile copyFileCompiler

    match "css/*" $ do
        route   idRoute
        compile compressCssCompiler

    match "papers/*" $ do
        route $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/paper.html" paperCtx
            >>= loadAndApplyTemplate "templates/default.html" paperCtx
            >>= relativizeUrls

    match "theses/*" $ do
        route $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/paper.html" paperCtx
            >>= loadAndApplyTemplate "templates/default.html" paperCtx
            >>= relativizeUrls

    match "workshops/*" $ do
        route $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/paper.html" paperCtx
            >>= loadAndApplyTemplate "templates/default.html" paperCtx
            >>= relativizeUrls                        

    match "teaching/*" $ do
      route $ setExtension "html"
      compile $ pandocCompiler
        >>= loadAndApplyTemplate "templates/teaching.html" defaultContext
        >>= loadAndApplyTemplate "templates/default.html" defaultContext
        >>= relativizeUrls

    match "news/*" $ do
      route $ setExtension "html"
      compile $ pandocCompiler
        >>= loadAndApplyTemplate "templates/news-item.html" paperCtx
        >>= loadAndApplyTemplate "templates/default.html" paperCtx
        >>= relativizeUrls

    match "education/*" $ do
      route $ setExtension "html"
      compile $ pandocCompiler
        >>= loadAndApplyTemplate "templates/school.html" paperCtx
        >>= loadAndApplyTemplate "templates/default.html" paperCtx
        >>= relativizeUrls

    match "posts/*" $ do
      route $ setExtension "html"
      compile $ mathCompiler
        >>= loadAndApplyTemplate "templates/post.html"    paperCtx
        >>= loadAndApplyTemplate "templates/default.html" paperCtx
        >>= relativizeUrls

    create ["whywry.md"] $ do
      route $ setExtension "html"
      compile $ pandocCompiler
          >>= applyAsTemplate defaultContext
          >>= loadAndApplyTemplate "templates/default.html" defaultContext
          >>= relativizeUrls

    create ["careerex.md"] $ do
      route $ setExtension "html"
      compile $ pandocCompiler
        >>= applyAsTemplate defaultContext
        >>= loadAndApplyTemplate "templates/default.html" defaultContext
        >>= relativizeUrls
   
    create ["news.html"] $ do
      route idRoute
      compile $ do
        news <- reverse <$> (chronological =<< loadAll "news/*")
        let newsCtx =
              listField "news" paperCtx (return news) `mappend`
              constField "title" "News"               `mappend`
              defaultContext
        getResourceBody
          >>= applyAsTemplate newsCtx
          >>= loadAndApplyTemplate "templates/default.html" newsCtx
          >>= relativizeUrls

    create ["posts.html"] $ do
      route idRoute
      compile $ do
        posts <- reverse <$> (chronological =<< loadAll "posts/*")
        let postCtx =
              listField "posts" postCtx (return posts) `mappend`
              defaultContext
        getResourceBody
          >>= applyAsTemplate postCtx
          >>= loadAndApplyTemplate "templates/default.html" postCtx
          >>= relativizeUrls

    create ["resume.tex"] $ do
      route idRoute
      compile $ do
        education <- recentFirst =<< loadAll "education/*"
        papers <- recentFirst =<< loadAll "papers/*"
        teaching <- reverse <$> (chronological =<< loadAll "teaching/*")
        let resumeCtx =
              listField "education" paperCtx (return education)     `mappend`
              listField "papers" paperCtx (return papers)           `mappend`
              listField "teaching" defaultContext (return teaching) `mappend`
              defaultContext

        getResourceBody
          >>= applyAsTemplate resumeCtx
          >>= loadAndApplyTemplate "templates/resume.tex" resumeCtx
          >>= relativizeUrls

        getResourceBody
          >>= applyAsTemplate resumeCtx
          >>= loadAndApplyTemplate "templates/resume.tex" resumeCtx
          >>= relativizeUrls

    match "templates/*" $ compile templateBodyCompiler

    match "index.html" $ do
        route idRoute
        compile $ do
            papers <- recentFirst =<< loadAll "papers/*"
            workshops <- recentFirst =<< loadAll "workshops/*"
            theses <- recentFirst =<< loadAll "theses/*"
            posts <- take 7 <$> (recentFirst =<< loadAll "posts/*")
            teaching <- reverse <$> (chronological =<< loadAll "teaching/*")
            news <- (take 7). reverse <$> (chronological =<< loadAll "news/*")
            let indexCtx =
                    listField "papers" paperCtx (return papers)           `mappend`
                    listField "teaching" defaultContext (return teaching) `mappend`
                    listField "news" paperCtx (return news)               `mappend`
                    listField "posts" paperCtx (return posts)             `mappend`
                    listField "workshops" paperCtx (return workshops)     `mappend`
                    listField "theses" paperCtx (return theses)           `mappend`
                    constField "title" "Home"                             `mappend`
                    defaultContext
                    
            getResourceBody
                >>= applyAsTemplate indexCtx
                >>= loadAndApplyTemplate "templates/default.html" indexCtx
                >>= relativizeUrls


--------------------------------------------------------------------------------
-- Render $...$, $$...$$, \(...\), and \[...\] via MathJax
mathCompiler :: Compiler (Item String)
mathCompiler =
    pandocCompilerWith readerOpts writerOpts
  where
    mathExts   = extensionsFromList [Ext_tex_math_dollars, Ext_tex_math_single_backslash]
    readerOpts = defaultHakyllReaderOptions
        { readerExtensions = readerExtensions defaultHakyllReaderOptions <> mathExts }
    writerOpts = defaultHakyllWriterOptions
        { writerHTMLMathMethod = MathJax "" }


--------------------------------------------------------------------------------
paperCtx :: Context String
paperCtx =
    dateField "date" "%B %e, %Y" `mappend`
    defaultContext
