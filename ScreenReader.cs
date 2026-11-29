using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;
using System.Threading;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Globalization;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

internal static class ScreenReader
{
    private static T Wait<T>(IAsyncOperation<T> op)
    {
        try
        {
            while (op.Status == AsyncStatus.Started) Thread.Sleep(8);
            return op.GetResults();
        }
        finally { op.Close(); }
    }

    public static int Main()
    {
        var engine = OcrEngine.TryCreateFromLanguage(new Language("en-US"))
            ?? OcrEngine.TryCreateFromUserProfileLanguages();
        if (engine == null) return 1;
        string encoded;
        while ((encoded = Console.ReadLine()) != null)
        {
            try
            {
                using (var stream = new InMemoryRandomAccessStream())
                using (var writer = new DataWriter(stream))
                {
                    var bytes = Convert.FromBase64String(encoded);
                    writer.WriteBytes(bytes);
                    Wait(writer.StoreAsync());
                    writer.DetachStream();
                    stream.Seek(0);
                    var decoder = Wait(BitmapDecoder.CreateAsync(stream));
                    using (var bitmap = Wait(decoder.GetSoftwareBitmapAsync()))
                    {
                        var result = Wait(engine.RecognizeAsync(bitmap));
                        var words = new List<object>();
                        foreach (var line in result.Lines)
                            foreach (var word in line.Words)
                                words.Add(new { y = word.BoundingRect.Y + word.BoundingRect.Height / 2, text = word.Text });
                        Console.WriteLine(new JavaScriptSerializer().Serialize(words));
                    }
                }
            }
            catch (Exception) { Console.WriteLine("null"); }
        }
        return 0;
    }
}
