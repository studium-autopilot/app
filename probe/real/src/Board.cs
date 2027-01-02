using System;
using System.Runtime.InteropServices;

/*
 * Microsoft's widget interfaces (`Microsoft.Windows.Widgets.winmd`, Windows App SDK), written out so far as the provider uses them: every
 * method up to the last one called, in Microsoft's order. With the metadata file instead, .NET Framework needs that file in the package's
 * root, where electron-builder puts none.
 */

/// <summary>A pinned widget; `GetDefinitionId` is its `Definition` in the manifest (`scripts/widgets.mjs`).</summary>
[ComImport, Guid("903c518b-40bc-5bc6-88f7-af9d81c0cdc1"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
public interface IWidgetContext {
  [return: MarshalAs(UnmanagedType.HString)] string GetId();
  [return: MarshalAs(UnmanagedType.HString)] string GetDefinitionId();
}

[ComImport, Guid("c593cc57-04b9-52ca-88ad-46fea21ea340"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
public interface IWidgetActionInvokedArgs {
  IWidgetContext GetContext();
  [return: MarshalAs(UnmanagedType.HString)] string GetVerb();
  [return: MarshalAs(UnmanagedType.HString)] string GetData();
}

[ComImport, Guid("2c226d54-2252-576b-a197-370b28d25c2f"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
public interface IWidgetContextChangedArgs {
  IWidgetContext GetContext();
}

/// <summary>What the board calls: a widget was pinned, unpinned, tapped or resized, comes into view or leaves it.</summary>
[ComImport, Guid("5c5774cc-72a0-452d-b9ed-075c0dd25eed"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
public interface IWidgetProvider {
  void CreateWidget(IWidgetContext widget);
  void DeleteWidget([MarshalAs(UnmanagedType.HString)] string id, [MarshalAs(UnmanagedType.HString)] string state);
  void OnActionInvoked(IWidgetActionInvokedArgs tap);
  void OnWidgetContextChanged(IWidgetContextChangedArgs change);
  void Activate(IWidgetContext widget);
  void Deactivate([MarshalAs(UnmanagedType.HString)] string id);
}

[ComImport, Guid("b09ca8f7-7424-5687-baaf-7dd6fa639672"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
interface IWidgetUpdateRequestOptions {
  [return: MarshalAs(UnmanagedType.HString)] string GetWidgetId();
  [return: MarshalAs(UnmanagedType.HString)] string GetTemplate();
  void SetTemplate([MarshalAs(UnmanagedType.HString)] string template);
  [return: MarshalAs(UnmanagedType.HString)] string GetData();
  void SetData([MarshalAs(UnmanagedType.HString)] string data);
}

[ComImport, Guid("e0e00af8-1d10-57a8-9419-3f568e854daa"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
interface IWidgetUpdateRequestOptionsFactory {
  IWidgetUpdateRequestOptions CreateInstance([MarshalAs(UnmanagedType.HString)] string widgetId);
}

[ComImport, Guid("71cb10c0-671e-48e3-b995-207940397123"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
interface IWidgetManager {
  void UpdateWidget(IWidgetUpdateRequestOptions update);
}

[ComImport, Guid("7f233b06-28e5-5e2b-8c04-a4fa747c28c7"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
interface IWidgetManagerStatics {
  IWidgetManager GetDefault();
}

static class Board {
  [DllImport("Microsoft.Windows.Widgets.dll", PreserveSig = false)]
  [return: MarshalAs(UnmanagedType.IUnknown)]
  static extern object DllGetActivationFactory([MarshalAs(UnmanagedType.HString)] string type);

  static object Factory(string type) { return DllGetActivationFactory("Microsoft.Windows.Widgets.Providers." + type); }

  /// <summary>Hands the board an Adaptive Card: its layout and what stands in it.</summary>
  public static void Show(string widgetId, string template, string data) {
    var update = ((IWidgetUpdateRequestOptionsFactory)Factory("WidgetUpdateRequestOptions")).CreateInstance(widgetId);
    update.SetTemplate(template);
    update.SetData(data);
    ((IWidgetManagerStatics)Factory("WidgetManager")).GetDefault().UpdateWidget(update);
  }
}
